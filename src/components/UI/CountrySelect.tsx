import React, { useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FiChevronDown } from 'react-icons/fi';
import { getCountryName } from '../../utils/countryName';
import Spinner from '../primitives/Spinner';
import Flag from '../primitives/Flag';
import { Popover, PopoverItem, PopoverNote } from '../primitives/Popover';

export interface Country {
  code: string;
  name: string;
}

interface CountrySelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** 外部传入的国家列表 */
  countries?: Country[];
  isLoading?: boolean;
}

const CountrySelect: React.FC<CountrySelectProps> = ({
  value,
  onChange,
  placeholder,
  countries = [],
  isLoading = false,
}) => {
  const { t } = useTranslation();
  const placeholderLabel = placeholder ?? t('common.country.selectPlaceholder');
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [inputValue, setInputValue] = useState(value);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // 为每个国家添加翻译名称
  const translatedCountries = countries.map((country) => ({
    ...country,
    translatedName: getCountryName(t, country.code, country.name),
  }));

  const filteredCountries = translatedCountries.filter(
    (country) =>
      country.translatedName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      country.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      country.code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  const openList = () => {
    setAnchor(fieldRef.current);
    setIsOpen(true);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = event.target.value.toUpperCase();
    setInputValue(newValue);
    setSearchTerm(newValue);
    openList();
    onChange(newValue);
  };

  const handleSelectCountry = (country: Country) => {
    setInputValue(country.code);
    onChange(country.code);
    setIsOpen(false);
    setSearchTerm('');
  };

  const handleClear = () => {
    setInputValue('');
    onChange('');
    setSearchTerm('');
    inputRef.current?.focus();
  };

  const selectedCountry = translatedCountries.find((country) => country.code === value);

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div ref={fieldRef} className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={handleInputChange}
            onFocus={openList}
            placeholder={placeholderLabel}
            disabled={isLoading}
            className="min-h-11 w-full rounded-lg border border-line bg-surface py-2 pl-3 pr-16 text-sm font-medium text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-hidden focus:ring-2 focus:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-12 sm:px-4 sm:pr-16"
          />

          {/* 国旗显示 */}
          {selectedCountry && (
            <span className="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2">
              <Flag
                code={selectedCountry.code.toLowerCase()}
                alt={selectedCountry.code}
                className="h-4"
                title={selectedCountry.translatedName}
              />
            </span>
          )}

          <button
            type="button"
            onClick={() => (isOpen ? setIsOpen(false) : openList())}
            aria-label={t('common.expand')}
            aria-expanded={isOpen}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-fg-subtle transition-colors hover:text-fg"
          >
            <FiChevronDown
              size={14}
              className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* 清除按钮 */}
        {value && (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-11 shrink-0 rounded-lg border border-line bg-surface-2 px-3 text-sm font-medium text-fg transition-colors hover:bg-surface-3 sm:min-h-12 sm:px-4"
          >
            {t('common.clear')}
          </button>
        )}
      </div>

      <Popover
        open={isOpen}
        anchor={anchor}
        onClose={() => {
          setIsOpen(false);
          setSearchTerm('');
        }}
        matchAnchorWidth
        gap={4}
        maxHeight={240}
        role="listbox"
        label={placeholderLabel}
        autoFocus={false}
      >
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-fg-subtle">
            <Spinner size="sm" />
            <span>{t('common.loading')}</span>
          </div>
        ) : filteredCountries.length > 0 ? (
          filteredCountries.map((country) => (
            <PopoverItem
              key={country.code}
              selected={country.code === value}
              hideCheck
              icon={<Flag code={country.code.toLowerCase()} alt={country.code} className="h-4" />}
              trailing={
                <span className="shrink-0 font-mono text-xs text-fg-subtle">{country.code}</span>
              }
              onClick={() => handleSelectCountry(country)}
            >
              {country.translatedName}
            </PopoverItem>
          ))
        ) : countries.length === 0 && !searchTerm ? (
          <PopoverNote>{t('common.noDataFound')}</PopoverNote>
        ) : (
          <PopoverNote>{t('common.noResults')}</PopoverNote>
        )}
      </Popover>
    </div>
  );
};

export default CountrySelect;
