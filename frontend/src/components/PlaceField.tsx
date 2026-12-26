import { useId, useState, type KeyboardEvent } from "react";
import type { Place } from "../api/types";
import { usePlaceSearch } from "../hooks/usePlaceSearch";

interface Props {
  label: string;
  placeholder: string;
  value: Place | null;
  error?: string | undefined;
  onChange: (place: Place | null) => void;
}

const labelOf = (place: Place) => {
  const region = place.detail.split(", ").slice(0, -1).join(", ");
  return region ? `${place.name}, ${region}` : place.name;
};

/** Text field with place suggestions, following the ARIA combobox pattern. */
export function PlaceField({ label, placeholder, value, error, onChange }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const text = draft ?? (value ? labelOf(value) : "");
  const { places, settled, failed } = usePlaceSearch(text, open);
  const showList = open && places.length > 0;
  const message = failed
    ? "Place search is unavailable. Try again shortly."
    : settled && places.length === 0
      ? "No matching place in North America."
      : null;

  const choose = (place: Place) => {
    onChange(place);
    setDraft(null);
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") setOpen(false);
    if (!showList) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const move = event.key === "ArrowDown" ? 1 : -1;
      setHighlighted((highlighted + move + places.length) % places.length);
    }
    const place = places[highlighted];
    if (event.key === "Enter" && place) {
      event.preventDefault();
      choose(place);
    }
  };

  return (
    <div className="row place">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList ? `${id}-${highlighted}` : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          setHighlighted(0);
          setOpen(true);
          if (value) onChange(null);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      {error && (
        <p className="row-error" id={`${id}-error`}>
          {error}
        </p>
      )}
      <ul
        className="suggestions"
        id={`${id}-list`}
        role="listbox"
        aria-label={`${label} suggestions`}
        hidden={!showList}
      >
        {places.map((place, index) => (
          <li
            key={`${place.lat},${place.lon}`}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === highlighted}
            onPointerDown={(event) => {
              // Keeps focus in the field so blur does not close the list first.
              event.preventDefault();
              choose(place);
            }}
          >
            <strong>{place.name}</strong>
            <span>{place.detail}</span>
          </li>
        ))}
      </ul>
      {open && message && (
        <p className="suggestions suggestions-empty" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
