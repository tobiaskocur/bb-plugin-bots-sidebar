import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  experimental_useSidebarThreads,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import type { PluginThreadHeaderActionProps } from "@get-bb/plugin-sdk/app";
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

export function ThreadContextReset({ threadId }: PluginThreadHeaderActionProps) {
  const { threads } = experimental_useSidebarThreads();
  const [target, setTarget] = useState<{ threadId: string; title: string } | null>(null);
  const thread = threads.find((entry) => entry.id === threadId);
  const title = thread?.title ?? thread?.titleFallback ?? "Untitled conversation";

  return <>
    <Button type="button" variant="ghost" className="h-7 px-2 text-xs" aria-label="Reset convo" onClick={() => setTarget({ threadId, title })}>Reset convo</Button>
    {target ? <ResetConversationContextDialog {...target} onClose={() => setTarget(null)} /> : null}
  </>;
}
