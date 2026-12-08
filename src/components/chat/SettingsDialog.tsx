import { useEffect, useState, type ReactNode } from "react";
import { Bell, Check, Cloud, KeyRound, Loader2, Sparkles, Trash2, Vibrate, X } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { KEY_FIELDS, type ApiKeys } from "@/lib/api-keys";
import { hapticSupported, type HapticKind } from "@/lib/haptics";
import type { Memory } from "@/lib/memory";
import type { PuterAccount } from "@/lib/puter-sync";
import type { BuiltInToneId, ModelOption, ToneId } from "@/lib/models";
import { TONES } from "@/lib/models";
import { MODE_LIMIT, modeToneId, type CustomMode } from "@/lib/modes";
import { cn } from "@/lib/utils";

const TONE_HINTS: Record<BuiltInToneId, string> = {
  coach: "Direct, warm, matches the answer to the question",
  analyst: "Numbers and deltas, minimal prose",
  explain: "Defines every term it mentions",
  straight: "Blunt, no praise, no hedging",
};

export function SettingsDialog({
  open,
  onOpenChange,
  models,
  model,
  onModelChange,
  tone,
  onToneChange,
  haptics,
  onHapticsChange,
  notificationsEnabled,
  onNotificationsChange,
  notificationSupported,
  notificationPermission,
  onHapticTest,
  chatCount,
  onClearChats,
  memories,
  onForgetMemory,
  account,
  syncState,
  onSignIn,
  onSignOut,
  modes,
  onCreateMode,
  onDeleteMode,
  apiKeys,
  onApiKeysChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  models: ModelOption[];
  model: string;
  onModelChange: (id: string) => void;
  tone: ToneId;
  onToneChange: (tone: ToneId) => void;
  haptics: boolean;
  onHapticsChange: (value: boolean) => void;
  notificationsEnabled: boolean;
  onNotificationsChange: (value: boolean) => void;
  notificationSupported: boolean;
  notificationPermission: NotificationPermission | "unsupported";
  onHapticTest: (kind: HapticKind) => void;
  chatCount: number;
  onClearChats: () => void;
  memories: Memory[];
  onForgetMemory: (id: string) => void;
  account: PuterAccount | null;
  syncState: "idle" | "saving" | "saved" | "error";
  onSignIn: () => void;
  onSignOut: () => void;
  modes: CustomMode[];
  onCreateMode: (name: string, instruction: string) => void;
  onDeleteMode: (id: string) => void;
  apiKeys: ApiKeys;
  onApiKeysChange: (keys: ApiKeys) => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [draftKeys, setDraftKeys] = useState<ApiKeys>(apiKeys);
  const keysDirty = KEY_FIELDS.some(
    (field) => (draftKeys[field.id] ?? "") !== (apiKeys[field.id] ?? ""),
  );
  const [modeName, setModeName] = useState("");
  const [modeInstruction, setModeInstruction] = useState("");
  const modeFull = modes.length >= MODE_LIMIT;
  const canSaveMode = !modeFull && modeName.trim().length > 0 && modeInstruction.trim().length > 0;
  useEffect(() => setDraftKeys(apiKeys), [apiKeys]);
  const canVibrate = hapticSupported();
  const synced = account?.signedIn === true && !account.guest;
  const syncLabel = !account
    ? "Checking Puter…"
    : synced
      ? `Signed in as ${account.username ?? "your Puter account"}`
      : account.signedIn
        ? "Temporary Puter session"
        : "Not signed in";
  const syncNote = synced
    ? syncState === "saving"
      ? "Saving the latest changes to your Puter account…"
      : syncState === "error"
        ? "The last sync failed. It retries with your next change."
        : "Text history syncs to your Puter account. Attached images stay in this browser."
    : account?.signedIn
      ? "Temporary accounts are deleted with the session. Create a Puter account to keep chats across devices."
      : "Sign in with Puter to keep chats across devices. Nothing leaves this browser until you do.";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirmClear(false);
        onOpenChange(next);
      }}
    >
      <DialogContent
        className="flex h-[88dvh] w-[calc(100vw-1.5rem)] max-w-[760px] flex-col gap-0 overflow-hidden border-border p-0 shadow-xl sm:h-[80dvh]"
        aria-describedby="settings-description"
      >
        <div className="shrink-0 border-b border-border/70 bg-gradient-to-br from-brand-soft to-background px-5 py-4">
          <DialogTitle className="text-[16px] font-semibold tracking-tight">Settings</DialogTitle>
          <DialogDescription
            id="settings-description"
            className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground"
          >
            Saved in this browser. Changes apply to your next message.
          </DialogDescription>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
          <Section title="Model" hint="What writes the answers and the chat titles.">
            <div className="max-h-56 overflow-y-auto rounded-xl border border-border bg-card/60 p-1">
              {models.map((option) => {
                const selected = option.id === model;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      onHapticTest("select");
                      onModelChange(option.id);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors",
                      selected ? "bg-accent text-foreground" : "hover:bg-accent/60",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {option.note && (
                      <span className="shrink-0 text-[10.5px] text-muted-foreground">
                        {option.note}
                      </span>
                    )}
                    {selected && <Check className="size-3.5 shrink-0 text-foreground" />}
                  </button>
                );
              })}
            </div>
          </Section>

          <Section title="Answer tone" hint="How the coach talks to you.">
            <div className="grid gap-1.5 sm:grid-cols-2">
              {TONES.map((option) => {
                const selected = option.id === tone;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      onHapticTest("select");
                      onToneChange(option.id);
                    }}
                    aria-pressed={selected}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-left transition-colors",
                      selected
                        ? "border-foreground/25 bg-accent"
                        : "border-border bg-card/60 hover:bg-accent/50",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-medium">
                      {option.label}
                      {selected && <Check className="size-3" />}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
                      {TONE_HINTS[option.id as BuiltInToneId]}
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section title="Your modes" hint="Write your own voice for the assistant.">
            <div className="rounded-xl border border-border bg-card/60 p-3">
              {modes.length > 0 && (
                <ul className="mb-3 space-y-1.5">
                  {modes.map((mode) => {
                    const id = modeToneId(mode.id);
                    const selected = tone === id;
                    return (
                      <li key={mode.id} className="flex items-start gap-2">
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            onHapticTest("select");
                            onToneChange(id);
                          }}
                          className={cn(
                            "min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-left transition-colors",
                            selected
                              ? "border-foreground/25 bg-accent"
                              : "border-border/70 hover:bg-accent/50",
                          )}
                        >
                          <span className="flex items-center gap-1.5 text-[12.5px] font-medium">
                            {mode.name}
                            {selected && <Check className="size-3" />}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                            {mode.instruction}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${mode.name}`}
                          onClick={() => onDeleteMode(mode.id)}
                          className="mt-1 grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!canSaveMode) return;
                  onCreateMode(modeName, modeInstruction);
                  setModeName("");
                  setModeInstruction("");
                }}
                className="space-y-2"
              >
                <label
                  htmlFor="mode-name"
                  className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground"
                >
                  <Sparkles className="size-3" />
                  New mode
                </label>
                <input
                  id="mode-name"
                  value={modeName}
                  maxLength={24}
                  onChange={(event) => setModeName(event.target.value)}
                  placeholder="Name — e.g. Race-week coach"
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-[12.5px] outline-none transition-colors focus:border-foreground/30"
                />
                <textarea
                  value={modeInstruction}
                  maxLength={280}
                  rows={3}
                  aria-label="How the mode should answer"
                  onChange={(event) => setModeInstruction(event.target.value)}
                  placeholder="How it should answer — e.g. You are my writing editor. Keep every reply under 120 words, suggest one concrete edit, and never sugar-coat weak sentences."
                  className="w-full resize-none rounded-lg border border-border bg-background px-2.5 py-1.5 text-[12.5px] leading-relaxed outline-none transition-colors focus:border-foreground/30"
                />
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 text-[10.5px] text-muted-foreground/70">
                    {modeFull
                      ? `Limit of ${MODE_LIMIT} modes reached. Delete one to add another.`
                      : "Saved in this browser. Pick it from the tone menu by the composer."}
                  </span>
                  <button
                    type="submit"
                    disabled={!canSaveMode}
                    className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-[11.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    Save mode
                  </button>
                </div>
              </form>
            </div>
          </Section>

          <Section
            title="Your API keys"
            hint="Add your own keys and the rate limits skip your requests."
          >
            <div className="rounded-xl border border-border bg-card/60 p-3">
              <div className="space-y-3">
                {KEY_FIELDS.map((field) => {
                  const saved = Boolean(apiKeys[field.id]);
                  const id = `api-key-${field.id}`;
                  return (
                    <div key={field.id}>
                      <label
                        htmlFor={id}
                        className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted-foreground"
                      >
                        <KeyRound className="size-3" />
                        {field.label}
                        {saved && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-400">
                            <Check className="size-2.5" /> saved
                          </span>
                        )}
                      </label>
                      <input
                        id={id}
                        type="password"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={draftKeys[field.id] ?? ""}
                        onChange={(event) =>
                          setDraftKeys((current) => ({
                            ...current,
                            [field.id]: event.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-[12px] outline-none transition-colors focus:border-foreground/30"
                      />
                      <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground/70">
                        {field.hint}
                      </p>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <span className="min-w-0 flex-1 text-[10.5px] leading-snug text-muted-foreground/70">
                  Stored in this browser only and sent with your own requests. Clear a field to fall
                  back to the shared key.
                </span>
                <button
                  type="button"
                  disabled={!keysDirty}
                  onClick={() => {
                    onHapticTest("done");
                    onApiKeysChange(draftKeys);
                  }}
                  className="shrink-0 rounded-lg bg-primary px-2.5 py-1 text-[11.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  Save keys
                </button>
              </div>
            </div>
          </Section>

          <Section
            title="Cloud sync"
            hint="Keep chats in your Puter account, not just this browser."
          >
            <div className="rounded-xl border border-border bg-card/60 p-3">
              <div className="flex items-center gap-2">
                <Cloud className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-[13px]">{syncLabel}</span>
                {synced ? (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    Sign out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={syncState === "saving"}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11.5px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {syncState === "saving" ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <Cloud className="size-3" />
                    )}
                    Sign in
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                {syncNote}
              </p>
            </div>
          </Section>

          <Section title="Memory" hint="Facts the assistant keeps about you, saved here.">
            <div className="rounded-xl border border-border bg-card/60 p-3">
              {memories.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                  Nothing saved yet. Goals, injuries and preferences you mention in a chat are
                  remembered for the next one.
                </p>
              ) : (
                <>
                  <p className="text-[13px]">
                    {memories.length} remembered fact{memories.length === 1 ? "" : "s"}
                  </p>
                  <ul className="mt-1.5 divide-y divide-border/70">
                    {memories.map((memory) => (
                      <li
                        key={memory.id}
                        className="flex items-start gap-2 py-1.5 text-[12.5px] leading-snug"
                      >
                        <span className="min-w-0 flex-1">{memory.text}</span>
                        <button
                          type="button"
                          aria-label={`Forget: ${memory.text}`}
                          onClick={() => onForgetMemory(memory.id)}
                          className="grid size-5 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          <X className="size-3" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </Section>

          <Section title="Notifications" hint="Optional reply-ready alerts for this browser.">
            <div className="flex items-start gap-3 rounded-xl border border-border bg-card/60 p-3">
              <Bell className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <label htmlFor="notifications" className="block text-[13px] font-medium">
                  Reply notifications
                </label>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  {!notificationSupported
                    ? "This browser does not support notifications."
                    : notificationPermission === "denied"
                      ? "Notifications are blocked by your browser. Change site permissions in browser settings to enable them."
                      : "Ask permission, then show an alert when a reply finishes while this tab is in the background. The app cannot send alerts after it is closed or send scheduled updates."}
                </p>
              </div>
              <Switch
                id="notifications"
                checked={notificationsEnabled}
                disabled={!notificationSupported || notificationPermission === "denied"}
                onCheckedChange={onNotificationsChange}
                aria-label="Reply notifications"
                className="mt-0.5 shrink-0"
              />
            </div>
          </Section>

          <Section title="Feel" hint="Small buzzes when something happens.">
            <div className="flex items-start gap-3 rounded-xl border border-border bg-card/60 p-3">
              <Vibrate className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <label htmlFor="haptics" className="block text-[13px] font-medium">
                  Vibration feedback
                </label>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">
                  {canVibrate
                    ? "Buzz on send, copy, redo and delete. Follows your system reduced-motion setting."
                    : "This browser has no Vibration API (iOS Safari doesn't). The setting is remembered for devices that do."}
                </p>
              </div>
              <Switch
                id="haptics"
                checked={haptics}
                onCheckedChange={(next) => {
                  onHapticsChange(next);
                  if (next) onHapticTest("done");
                }}
                aria-label="Vibration feedback"
                className="mt-0.5 shrink-0"
              />
            </div>
          </Section>

          <Section title="Chats" hint="Threads are stored only in this browser.">
            <div className="rounded-xl border border-border bg-card/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-[13px]">
                  {chatCount === 0
                    ? "No saved chats"
                    : `${chatCount} saved chat${chatCount === 1 ? "" : "s"}`}
                </span>
                {confirmClear ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-lg px-2 py-1 text-[11.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClear(false);
                        onClearChats();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-destructive px-2.5 py-1 text-[11.5px] font-medium text-destructive-foreground transition-opacity hover:opacity-90"
                    >
                      <Trash2 className="size-3" />
                      Delete all
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={chatCount === 0}
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
                  >
                    <Trash2 className="size-3" />
                    Clear all
                  </button>
                )}
              </div>
            </div>
          </Section>
        </div>

        <div className="shrink-0 border-t border-border/70 px-5 py-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-full rounded-xl bg-primary py-2.5 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.99]"
          >
            Done
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        {title}
      </h3>
      <p className="mt-0.5 mb-2 text-[11.5px] text-muted-foreground/80">{hint}</p>
      {children}
    </section>
  );
}
