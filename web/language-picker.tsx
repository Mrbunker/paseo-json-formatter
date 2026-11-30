import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";

const languages = [{ value: "zh-CN", label: "简体中文" }, { value: "en", label: "English" }];

export function LanguagePicker({ locale, onChange }: { locale: string; onChange(locale: string): void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const label = locale === "zh-CN" ? "语言" : "Language";
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return <div className="language-picker" ref={root}>
    <button className="chrome-button language-trigger" ref={trigger} aria-label={label} title={label}
      aria-haspopup="menu" aria-expanded={open} aria-controls="language-menu" onClick={() => setOpen(!open)}>
      <Languages size={14} /><span>{locale === "zh-CN" ? "中文" : "EN"}</span><ChevronDown size={10} />
    </button>
    {open ? <div className="language-menu" id="language-menu" role="menu" aria-label={label} ref={menu}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
        else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const items = [...menu.current!.querySelectorAll<HTMLButtonElement>('button')];
          const index = items.indexOf(document.activeElement as HTMLButtonElement);
          items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
            (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
        } else if (event.key === "Tab") setOpen(false);
      }}>
      {languages.map((language) => <button key={language.value} role="menuitemradio" aria-checked={locale === language.value}
        onClick={() => { onChange(language.value); setOpen(false); trigger.current?.focus(); }}>
        <span>{language.label}</span>{locale === language.value ? <Check size={14} /> : null}
      </button>)}
    </div> : null}
  </div>;
}
