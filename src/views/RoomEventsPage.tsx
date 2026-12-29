import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ArrowUp, ChevronDown, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import RoomEventItem from '../components/Multiplayer/RoomEventItem';
import RoomGameCard from '../components/Multiplayer/RoomGameCard';
import Spinner from '../components/primitives/Spinner';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import { useSsrData } from '@/contexts/useSsrData';
import type { RoomEventsResponse } from '@/types';
import { multiplayerAPI } from '@/utils/api';
import { formatDateTimeShort } from '@/utils/format';
import {
  ROOM_EVENTS_FETCH_LIMIT,
  ROOM_EVENTS_POLL_INTERVAL_MS,
  buildRoomEventTimeline,
  computeNextEventCursor,
  createRoomEventsData,
  mergeRoomEventsData,
} from '@/utils/roomEvents';
import type { RoomEventsData, RoomEventTimelineItem } from '@/utils/roomEvents';
import { getApiErrorStatus } from '@/utils/typeGuards';

const ACTION_BUTTON_CLASS =
  'inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-btn-bg px-4 text-sm font-semibold text-fg transition-colors hover:bg-btn-bg-hover disabled:cursor-wait disabled:opacity-60';

const RoomEventsPage = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { publicPage } = useSsrData();
  const { t, i18n } = useTranslation();

  const numericRoomId = roomId && /^\d+$/.test(roomId) ? Number(roomId) : null;
  const initialPayload: RoomEventsResponse | null =
    publicPage && publicPage.pathname === `/multiplayer/rooms/${roomId}/events`
      ? (publicPage.roomEvents ?? null)
      : null;

  const [data, setData] = useState<RoomEventsData | null>(() =>
    initialPayload ? createRoomEventsData(initialPayload) : null
  );
  const [loading, setLoading] = useState(!initialPayload);
  const [error, setError] = useState<string | null>(null);
  const [loadingPrevious, setLoadingPrevious] = useState(false);
  const [loadingNext, setLoadingNext] = useState(false);

  const dataRef = useRef(data);
  const loadedRoomIdRef = useRef<number | null>(initialPayload && numericRoomId !== null ? numericRoomId : null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    if (numericRoomId === null || !Number.isSafeInteger(numericRoomId) || numericRoomId <= 0) {
      setError(t('roomEvents.error.invalidId'));
      setLoading(false);
      return;
    }
    if (loadedRoomIdRef.current === numericRoomId) return;

    const controller = new AbortController();
    setData(null);
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        const payload = await multiplayerAPI.getRoomEvents(
          numericRoomId,
          { limit: ROOM_EVENTS_FETCH_LIMIT },
          controller.signal
        );
        if (controller.signal.aborted) return;
        loadedRoomIdRef.current = numericRoomId;
        setData(createRoomEventsData(payload));
      } catch (loadError) {
        if (controller.signal.aborted) return;
        const status = getApiErrorStatus(loadError);
        setError(
          status === 404
            ? t('roomEvents.notFound')
            : status === 422
              ? t('roomEvents.error.notRealtime')
              : t('roomEvents.error.loadFailed')
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void load();
    return () => controller.abort();
  }, [numericRoomId, t]);

  const isOngoing = data !== null && data.room.ends_at === null;
  const hasPrevious = data !== null && data.events.length > 0 && data.events[0].id !== data.firstEventId;
  const lastEvent = data && data.events.length > 0 ? data.events[data.events.length - 1] : null;
  const hasNext = data !== null && (isOngoing || (data.lastEventId > 0 && lastEvent?.id !== data.lastEventId));

  useEffect(() => {
    if (!isOngoing || numericRoomId === null) return;

    let cancelled = false;
    let timer: number | undefined;

    const mergePayload = (payload: RoomEventsResponse) => {
      setData((previous) =>
        previous ? mergeRoomEventsData(previous, payload, 'append') : createRoomEventsData(payload)
      );
    };

    const tick = async () => {
      const current = dataRef.current;
      if (!current || cancelled) return;
      const after = computeNextEventCursor(current);

      let payload: RoomEventsResponse;
      try {
        payload = await multiplayerAPI.getRoomEvents(numericRoomId, {
          after,
          limit: ROOM_EVENTS_FETCH_LIMIT,
        });
      } catch {
        if (!cancelled) {
          timer = window.setTimeout(tick, ROOM_EVENTS_POLL_INTERVAL_MS);
        }
        return;
      }
      if (cancelled) return;

      if (payload.room.ends_at !== null) {
        // Give the realtime server a moment to persist the event written
        // alongside the room's end date, then fetch anything left over.
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        if (cancelled) return;
        try {
          const followUp = await multiplayerAPI.getRoomEvents(numericRoomId, {
            after: payload.last_event_id,
            limit: ROOM_EVENTS_FETCH_LIMIT,
          });
          if (cancelled) return;
          setData((previous) => {
            if (!previous) return createRoomEventsData(payload);
            const merged = mergeRoomEventsData(previous, payload, 'append');
            return followUp.events.length > 0 ? mergeRoomEventsData(merged, followUp, 'append') : merged;
          });
        } catch {
          if (!cancelled) mergePayload(payload);
        }
        return;
      }

      mergePayload(payload);
      timer = window.setTimeout(tick, ROOM_EVENTS_POLL_INTERVAL_MS);
    };

    timer = window.setTimeout(tick, ROOM_EVENTS_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [isOngoing, numericRoomId]);

  const handleLoadPrevious = useCallback(async () => {
    if (!data || numericRoomId === null || loadingPrevious) return;
    const firstEvent = data.events[0];
    if (!firstEvent) return;

    setLoadingPrevious(true);
    try {
      const payload = await multiplayerAPI.getRoomEvents(numericRoomId, {
        before: firstEvent.id,
        limit: ROOM_EVENTS_FETCH_LIMIT,
      });
      setData((previous) =>
        previous && payload.events.length > 0 ? mergeRoomEventsData(previous, payload, 'prepend') : previous
      );
    } catch {
      toast.error(t('roomEvents.error.loadMoreFailed'));
    } finally {
      setLoadingPrevious(false);
    }
  }, [data, loadingPrevious, numericRoomId, t]);

  const handleLoadNext = useCallback(async () => {
    if (!data || numericRoomId === null || loadingNext) return;
    const after = data.events.length > 0 ? computeNextEventCursor(data) : undefined;

    setLoadingNext(true);
    try {
      const payload = await multiplayerAPI.getRoomEvents(numericRoomId, {
        after,
        limit: ROOM_EVENTS_FETCH_LIMIT,
      });
      setData((previous) => {
        if (!previous || previous.events.length === 0) return createRoomEventsData(payload);
        return mergeRoomEventsData(previous, payload, 'append');
      });
    } catch {
      toast.error(t('roomEvents.error.loadMoreFailed'));
    } finally {
      setLoadingNext(false);
    }
  }, [data, loadingNext, numericRoomId, t]);

  const timeline = useMemo(() => (data ? buildRoomEventTimeline(data, hasPrevious) : []), [data, hasPrevious]);

  if (loading && !data) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4">
        <LoadingSpinner size="lg" />
        <p className="text-sm text-fg-muted">{t('roomEvents.loading')}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="max-w-md rounded-lg border border-line bg-card p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-fg">{t('roomEvents.title')}</h1>
          <p className="mt-2 text-sm text-fg-muted">{error ?? t('roomEvents.error.loadFailed')}</p>
        </div>
      </div>
    );
  }

  const renderTimelineItem = (item: RoomEventTimelineItem) => {
    if (item.kind === 'event') {
      return (
        <div key={item.key} className="rounded-lg border border-line bg-card">
          <RoomEventItem event={item.event} users={data.users} />
        </div>
      );
    }

    const playlistItem = data.playlistItems[item.playlistItemId];
    if (!playlistItem) return null;
    const beatmap = data.beatmaps[playlistItem.beatmap_id];
    const beatmapset = beatmap ? data.beatmapsets[beatmap.beatmapset_id] : undefined;
    return (
      <RoomGameCard
        key={item.key}
        playlistItem={playlistItem}
        beatmap={beatmap}
        beatmapset={beatmapset}
        users={data.users}
      />
    );
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-8">
      <header className="rounded-lg border border-line bg-card shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <div className="text-xs font-medium text-fg-subtle">{t('roomEvents.roomTitle', { id: data.room.id })}</div>
            <h1 className="mt-1 wrap-break-word text-xl font-extrabold text-fg sm:text-2xl">{data.room.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {t('roomEvents.participantCount', { count: data.room.participant_count })}
              </span>
              <span>{t(`roomEvents.teamTypes.${data.room.type}`, { defaultValue: data.room.type })}</span>
              {data.room.starts_at && (
                <span suppressHydrationWarning>
                  {t('roomEvents.startedAt', {
                    date: formatDateTimeShort(data.room.starts_at, i18n.language),
                  })}
                </span>
              )}
            </div>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
              isOngoing ? 'border-success/40 bg-success/10 text-success' : 'border-line bg-surface-2 text-fg-muted'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${isOngoing ? 'animate-pulse bg-success' : 'bg-fg-subtle'}`} />
            {t(isOngoing ? 'roomEvents.live' : 'roomEvents.ended')}
          </span>
        </div>
      </header>

      <div className="mt-4 space-y-2">
        {hasPrevious && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleLoadPrevious}
              disabled={loadingPrevious}
              className={ACTION_BUTTON_CLASS}
            >
              {loadingPrevious ? <Spinner size="sm" /> : <ArrowUp className="h-4 w-4" aria-hidden="true" />}
              {t(loadingPrevious ? 'roomEvents.events.loading' : 'roomEvents.events.loadPrevious')}
            </button>
          </div>
        )}

        {timeline.length === 0 && (
          <div className="rounded-lg border border-line bg-card px-4 py-10 text-center text-sm text-fg-muted">
            {t('roomEvents.events.empty')}
          </div>
        )}

        {timeline.map(renderTimelineItem)}

        {hasNext && (
          <div className="flex flex-col items-center gap-2 py-3">
            {isOngoing && !loadingNext && (
              <div className="flex items-center gap-2 text-xs text-fg-subtle">
                <Spinner size="sm" />
                {t('roomEvents.events.inProgress')}
              </div>
            )}
            <button type="button" onClick={handleLoadNext} disabled={loadingNext} className={ACTION_BUTTON_CLASS}>
              {loadingNext ? <Spinner size="sm" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
              {t(loadingNext ? 'roomEvents.events.loading' : 'roomEvents.events.loadNext')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default RoomEventsPage;
