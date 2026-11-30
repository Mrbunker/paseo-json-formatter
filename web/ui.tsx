import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FlatList, TextInput, View, type ViewProps } from "react-native";
import type { ToastApi } from "@getpaseo/plugin/client/ui";
import { Binary, Braces, Check, ChevronDown, ChevronRight, ChevronUp, CircleAlert, Clipboard, ClipboardPaste,
  Copy, ExternalLink, FileJson, FoldVertical, GripVertical, IndentDecrease, IndentIncrease, Info, ListTree,
  Maximize2, MessageSquarePlus, Moon, Route, Search, SendHorizontal, Sparkles, Sun, Table2, Trash2, Undo2, UnfoldVertical, X } from "lucide-react";

export { FlatList, TextInput };
const icons = { Binary, Braces, Check, ChevronDown, ChevronRight, ChevronUp, CircleAlert, Clipboard, ClipboardPaste,
  Copy, ExternalLink, FileJson, FoldVertical, GripVertical, IndentDecrease, IndentIncrease, Info, ListTree,
  Maximize2, MessageSquarePlus, Moon, Route, Search, SendHorizontal, Sparkles, Sun, Table2, Trash2, Undo2, UnfoldVertical, X };
export function Icon({ name, size = 16, color }: { name: string; size?: number; color?: string }) {
  const Component = icons[name as keyof typeof icons] ?? Braces;
  return <Component size={size} color={color} aria-hidden="true" style={{ flexShrink: 0 }} />;
}
export async function copyText(text: string) {
  if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
  await navigator.clipboard.writeText(text);
}
const Toast = createContext<ToastApi>({ show() {}, error() {} });
export const ToastProvider = Toast.Provider;
export const useToast = () => useContext(Toast);

function BrowserModal({ title, open, onOpenChange, children }: {
  title: string; open: boolean; onOpenChange(open: boolean): void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    else if (!open && element?.open) element.close();
  }, [open]);
  return createPortal(<dialog ref={dialog} className="json-dialog" aria-label={title}
    onCancel={(event) => { event.preventDefault(); onOpenChange(false); }}
    onClick={(event) => {
      if (event.target === dialog.current) {
        const rect = dialog.current!.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onOpenChange(false);
      }
    }}>
    <div className="dialog-header"><span>{title}</span><button className="chrome-button" aria-label="Close" onClick={() => onOpenChange(false)}><X size={14} /></button></div>
    {children}
  </dialog>, document.body);
}
function ModalContent({ scrollable: _scrollable, contentContainerStyle, style, ...props }: ViewProps & {
  scrollable?: boolean; contentContainerStyle?: ViewProps["style"];
}) {
  return <View {...props} style={[{ minHeight: 0 }, style, contentContainerStyle]} />;
}
export const Modal = Object.assign(BrowserModal, { Content: ModalContent });
