import { useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import {
  experimental_useSidebarThreads,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "../contract";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

export function ResetConversationContextDialog({ threadId, title, onClose }: {
  threadId: string;
  title: string;
  onClose: () => void;
}) {
  const rpc = useRpc<typeof rpcContract>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resetting = useRef(false);

  async function reset() {
    if (resetting.current) return;
    resetting.current = true;
    setPending(true);
    setError(null);
    try {
      await rpc.call("conversation_clear_context", { threadId });
      toast.success("Conversation context reset");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      resetting.current = false;
      setPending(false);
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !resetting.current) onClose(); }}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Reset conversation context?</DialogTitle>
        <DialogDescription>Reset the saved model context for “{title}”? Conversation history remains unchanged. The next message starts with fresh context.</DialogDescription>
      </DialogHeader>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>Cancel</Button>
        <Button type="button" variant="destructive" disabled={pending} onClick={() => void reset()}>{pending ? "Resetting…" : "Reset context"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

let requested: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function setRequested(threadId: string | null) { requested = threadId; listeners.forEach((listener) => listener()); }

/** Header thread action `run`: asks the app overlay to confirm a reset for this thread. */
export function requestContextReset(threadId: string) { setRequested(threadId); }

/** App overlay that hosts the confirmation for the header "Reset convo" action. */
export function ContextResetOverlay() {
  const threadId = useSyncExternalStore(subscribe, () => requested);
  const { threads } = experimental_useSidebarThreads();
  if (!threadId) return null;
  const thread = threads.find((entry) => entry.id === threadId);
  const title = thread?.title ?? thread?.titleFallback ?? "Untitled conversation";
  return <ResetConversationContextDialog threadId={threadId} title={title} onClose={() => setRequested(null)} />;
}
