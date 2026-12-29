import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, CheckCircle2, Circle, Plus, UserMinus, UserPlus, UserX, X, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { RealtimeRoomEventJson, RealtimeRoomEventType, RoomEventUser } from '@/types';
import { formatDateTimeShort } from '@/utils/format';
import UserLink from '../UI/UserLink';

interface RoomEventItemProps {
  event: RealtimeRoomEventJson;
  users: Record<number, RoomEventUser>;
}

interface UserEventCopy {
  textKey: string;
  noUserKey: string;
}

const EVENT_ICONS: Partial<Record<RealtimeRoomEventType, LucideIcon>> = {
  game_aborted: XCircle,
  game_completed: CheckCircle2,
  host_changed: ArrowLeftRight,
  player_joined: UserPlus,
  player_kicked: UserX,
  player_left: UserMinus,
  room_created: Plus,
  room_disbanded: X,
};

const EVENT_ICON_CLASSES: Partial<Record<RealtimeRoomEventType, string>> = {
  game_aborted: 'text-danger',
  game_completed: 'text-success',
  host_changed: 'text-accent',
  player_joined: 'text-accent',
  player_kicked: 'text-danger',
  room_created: 'text-accent',
  room_disbanded: 'text-danger',
};

const USER_EVENT_COPY: Partial<Record<RealtimeRoomEventType, UserEventCopy>> = {
  host_changed: {
    textKey: 'roomEvents.events.hostChanged',
    noUserKey: 'roomEvents.events.hostChangedNoUser',
  },
  player_joined: {
    textKey: 'roomEvents.events.playerJoined',
    noUserKey: 'roomEvents.events.playerJoinedNoUser',
  },
  player_kicked: {
    textKey: 'roomEvents.events.playerKicked',
    noUserKey: 'roomEvents.events.playerKickedNoUser',
  },
  player_left: {
    textKey: 'roomEvents.events.playerLeft',
    noUserKey: 'roomEvents.events.playerLeftNoUser',
  },
  room_created: {
    textKey: 'roomEvents.events.roomCreated',
    noUserKey: 'roomEvents.events.roomCreatedNoUser',
  },
};

const FIXED_EVENT_KEYS: Partial<Record<RealtimeRoomEventType, string>> = {
  game_aborted: 'roomEvents.events.gameAborted',
  game_completed: 'roomEvents.events.gameCompleted',
  room_disbanded: 'roomEvents.events.roomDisbanded',
};

const RoomEventItem = ({ event, users }: RoomEventItemProps) => {
  const { t, i18n } = useTranslation();
  const eventType = event.event_type;

  if (eventType === 'unknown' || eventType === 'game_started') {
    return null;
  }

  const user = event.user_id !== null ? users[event.user_id] : undefined;
  const Icon = EVENT_ICONS[eventType] ?? Circle;
  const iconClass = EVENT_ICON_CLASSES[eventType] ?? 'text-fg-subtle';
  const fixedKey = FIXED_EVENT_KEYS[eventType];
  const userCopy = USER_EVENT_COPY[eventType];

  let content: ReactNode = null;
  if (fixedKey) {
    content = t(fixedKey);
  } else if (userCopy) {
    content = user ? (
      <>
        <UserLink userId={user.id} username={user.username} className="font-semibold text-fg" />
        {t(userCopy.textKey)}
      </>
    ) : (
      t(userCopy.noUserKey)
    );
  }

  return (
    <div className="flex items-center gap-3 px-4 py-2">
      <time
        dateTime={event.created_at}
        className="w-32 shrink-0 text-right text-xs tabular-nums text-fg-subtle sm:w-36"
        suppressHydrationWarning
      >
        {formatDateTimeShort(event.created_at, i18n.language)}
      </time>
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 ${iconClass}`}>
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 text-sm text-fg-muted">{content}</div>
    </div>
  );
};

export default RoomEventItem;
