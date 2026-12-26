import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Button, Modal } from './ui';

interface ToastMsg {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

interface Feedback {
  toast(text: string, action?: ToastMsg['action']): void;
  confirm(opts: { title: string; message: ReactNode; confirmLabel?: string; danger?: boolean }): Promise<boolean>;
}

const Ctx = createContext<Feedback | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [dialog, setDialog] = useState<null | {
    title: string;
    message: ReactNode;
    confirmLabel?: string;
    danger?: boolean;
  }>(null);
  const resolver = useRef<(v: boolean) => void>(() => {});
  const seq = useRef(0);

  const toast = useCallback<Feedback['toast']>((text, action) => {
    const id = ++seq.current;
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }, []);

  const confirm = useCallback<Feedback['confirm']>((opts) => {
    setDialog(opts);
    return new Promise<boolean>((res) => {
      resolver.current = res;
    });
  }, []);

  const close = (v: boolean) => {
    setDialog(null);
    resolver.current(v);
  };

  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}
      <Modal
        open={!!dialog}
        onClose={() => close(false)}
        title={dialog?.title ?? ''}
        footer={
          <>
            <Button onClick={() => close(false)}>Abbrechen</Button>
            <Button variant={dialog?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>
              {dialog?.confirmLabel ?? 'Bestätigen'}
            </Button>
          </>
        }
      >
        <div className="text-sm text-muted">{dialog?.message}</div>
      </Modal>
      <div aria-live="polite" className="pointer-events-none fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col gap-2 lg:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-4 rounded-lg bg-ink px-4 py-2.5 text-sm text-bg shadow-lg"
          >
            <span>{t.text}</span>
            {t.action && (
              <button
                type="button"
                className="font-semibold underline underline-offset-2"
                onClick={() => {
                  t.action!.run();
                  setToasts((x) => x.filter((y) => y.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useFeedback() {
  const f = useContext(Ctx);
  if (!f) throw new Error('useFeedback außerhalb von FeedbackProvider');
  return f;
}
