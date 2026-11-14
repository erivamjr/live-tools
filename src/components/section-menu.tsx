import { Button } from "./ui/button";

export function SectionMenu<T extends string>({
  label, sections, selected, onSelect,
}: {
  label: string;
  sections: Record<T, string>;
  selected: T;
  onSelect: (section: T) => void;
}) {
  return (
    <nav className="section-menu" aria-label={label}>
      {(Object.keys(sections) as T[]).map((section) => (
        <Button key={section} variant={section === selected ? "default" : "outline"}
          aria-current={section === selected ? "page" : undefined} onClick={() => onSelect(section)}>
          {sections[section]}
        </Button>
      ))}
    </nav>
  );
}
