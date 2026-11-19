import { useCallback, useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { experimental_useSidebarThreads, useRealtime, useRealtimeConnectionState, useRpc } from "@get-bb/plugin-sdk/app";
import type { ExperimentalThreadHeaderRowProps } from "@get-bb/plugin-sdk/app";
import type { BotMetadata, rpcContract } from "../contract";
import { useIsCompactViewport } from "./ui/hooks/use-compact-viewport";
import { usePortalScopeProps } from "../lib/portal-scope";
import { BotIcon } from "./bot-icon";
import { ConversationStatusIcon } from "./conversation-status-icon";

type Identity = Pick<BotMetadata, "id" | "name" | "role" | "avatar">;

export function ThreadIdentity({ threadId }: ExperimentalThreadHeaderRowProps) {
  const isCompactViewport = useIsCompactViewport();
  const rpc = useRpc<typeof rpcContract>();
  const scope = usePortalScopeProps();
  const { threads } = experimental_useSidebarThreads();
  const connection = useRealtimeConnectionState();
  const sequence = useRef(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const [result, setResult] = useState<{ threadId: string; bot: Identity | null; failed: boolean } | null>(null);
  const refresh = useCallback(() => {
    const request = ++sequence.current;
    void rpc.call("conversation_identities", { threadIds: [threadId] }).then(([identity]) => {
      if (request === sequence.current) setResult({ threadId, bot: identity.bot, failed: false });
    }, () => {
      if (request === sequence.current) setResult({ threadId, bot: null, failed: true });
    });
  }, [rpc, threadId]);
  useEffect(() => { refresh(); return () => { sequence.current++; }; }, [refresh, connection]);
  useRealtime("project-bots-changed", refresh);
  const current = result?.threadId === threadId ? result : null;
  const bot = current?.bot;
  const name = !current ? "Načítavam…" : current.failed ? "Identita nedostupná" : bot?.name ?? "Agent";
  const thread = threads.find((entry) => entry.id === threadId);
  const avatar = <BotIcon avatar={bot ? { ...bot.avatar, motion: "still" } : { color: "currentColor", shape: "round", expression: "neutral", motion: "still" }} size={24} />;
  return <Popover.Root key={threadId}>
    <Popover.Trigger asChild>
      <button ref={trigger} type="button" className="bot-thread-identity" data-compact={isCompactViewport || undefined} aria-label={`Účastníci: Tobias a ${name}`} title={`Tobias · ${name}`}>
        <span className="bot-thread-pair" aria-hidden="true"><span className="bot-user-avatar">T</span><span className="bot-thread-avatar">{avatar}</span></span>
        {!isCompactViewport && <span className="bot-thread-name">{name}</span>}
        {thread && <span className="bot-thread-status"><ConversationStatusIcon thread={thread} /></span>}
      </button>
    </Popover.Trigger>
    <Popover.Portal><Popover.Content {...scope} className="bot-identity-popover" align="end" sideOffset={8} collisionPadding={8} aria-label="Účastníci konverzácie" onEscapeKeyDown={(event) => event.stopPropagation()} onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}>
      <div className="bot-identity-person"><span className="bot-user-avatar" aria-hidden="true">T</span><div><strong>Tobias</strong><small>Ty</small></div></div>
      <div className="bot-identity-person"><span className="bot-thread-avatar" aria-hidden="true">{avatar}</span><div><strong>{name}</strong><small>{!current ? "Overujem identitu konverzácie" : current.failed ? "Identitu sa nepodarilo overiť" : bot?.role || "Agent bez špecialistu"}</small></div></div>
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}
