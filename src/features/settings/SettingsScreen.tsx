import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { useAppData } from '../../app/useAppData';
import { allClipUrls, AUDIO_TOTAL_MB } from '../../audio/saveAll';
import {
  backupFileName,
  exportProgress,
  getLastExportAt,
  markExported,
  mergeBackupEvents,
  parseBackup,
} from '../../db/backup';
import {
  readThemePreference,
  safeLocalStorage,
  setThemePreference,
  type ThemePreference,
} from '../../design/theme';
import { withGoal } from '../../domain/progress';
import type { Settings } from '../../domain/settings';
import { HeaderBubble } from '../../ui/HeaderBubble';
import { InstallSheet } from '../../ui/InstallSheet';
import { TAB_BAR_SPACE, TabBar } from '../../ui/TabBar';
import { shareOrDownload } from './shareFile';

const SHELL = `flex min-h-dvh flex-col bg-bg pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-ink ${TAB_BAR_SPACE}`;
const PANEL = 'rounded-streak bg-surface shadow-button';
const SECTION = 'px-2 pt-1.5 text-[13px] font-bold text-muted';
const MAX_REVIEW_OPTIONS = [50, 100, 150, 200, 300, 500] as const;
const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

const fmt = (n: number) => n.toLocaleString('en-GB');

function systemMedia(): Pick<MediaQueryList, 'matches'> {
  return typeof matchMedia === 'function'
    ? matchMedia('(prefers-color-scheme: dark)')
    : { matches: false };
}

function applyTheme(pref: ThemePreference) {
  setThemePreference(
    pref,
    safeLocalStorage(),
    document.documentElement,
    systemMedia(),
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center justify-between border-b border-line last:border-b-0">
      {children}
    </div>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center disabled:opacity-40"
    >
      <span
        aria-hidden="true"
        className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-[18px] font-bold text-primary"
      >
        {children}
      </span>
    </button>
  );
}

function SwitchRow({
  label,
  note,
  on,
  onChange,
}: {
  label: string;
  note?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Row>
      <span className="flex flex-col">
        <span className="text-[15px] font-bold">{label}</span>
        {note && <span className="text-[12px] text-muted">{note}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className="flex h-11 w-[50px] items-center"
      >
        <span
          aria-hidden="true"
          className={`relative h-[30px] w-[50px] rounded-full ${
            on ? 'bg-primary' : 'bg-line'
          }`}
        >
          <span
            className={`absolute top-[3px] size-6 rounded-full bg-surface shadow-chip ${
              on ? 'right-[3px]' : 'left-[3px]'
            }`}
          />
        </span>
      </button>
    </Row>
  );
}

export default function SettingsScreen() {
  const {
    db,
    words,
    settings,
    ctx,
    player,
    updateSettings,
    storagePersisted,
    audioSave,
    startAudioSave,
    cancelAudioSave,
  } = useAppData();
  const [saveFailed, setSaveFailed] = useState(false);
  const [retentionDraft, setRetentionDraft] = useState<number | null>(null);
  const [theme, setTheme] = useState<ThemePreference>(() =>
    readThemePreference(safeLocalStorage()),
  );
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const [importMsg, setImportMsg] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const slider = useRef<HTMLInputElement>(null);

  const urls = useMemo(() => allClipUrls(words), [words]);
  // Recomputed on every render, so it follows audioSave changes.
  const cachedClips = player.cachedCount(urls);

  const loadLastExport = useCallback(() => {
    getLastExportAt(db).then(setLastExport, () => {});
  }, [db]);
  useEffect(loadLastExport, [loadLastExport]);

  const save = async (patch: Partial<Settings>): Promise<boolean> => {
    try {
      await updateSettings(patch);
      setSaveFailed(false);
      return true;
    } catch {
      setSaveFailed(true);
      return false;
    }
  };

  // Saves on the native change event (end of a drag), not on every input event.
  const commitRetention = useRef((_value: number) => {});
  useEffect(() => {
    commitRetention.current = (value: number) => {
      void save({ retention: value / 100 }).then(() => setRetentionDraft(null));
    };
  });
  useEffect(() => {
    const el = slider.current;
    if (!el) return;
    const onChange = () => commitRetention.current(Number(el.value));
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, []);

  const goal = settings.goals.at(-1)!.cards;
  const setGoal = (cards: number) =>
    void save({ goals: withGoal(settings.goals, cards, new Date()) });

  const retentionPct = retentionDraft ?? Math.round(settings.retention * 100);

  const pickTheme = (pref: ThemePreference) => {
    setTheme(pref);
    applyTheme(pref);
  };

  const doExport = async () => {
    setBusy(true);
    setExportFailed(false);
    try {
      const now = new Date();
      const backup = await exportProgress(db, ctx.deviceId, theme, now);
      const file = new File(
        [JSON.stringify(backup, null, 2)],
        backupFileName(now),
        {
          type: 'application/json',
        },
      );
      if ((await shareOrDownload(file)) !== 'cancelled') {
        await markExported(db, now);
        loadLastExport();
      }
    } catch {
      setExportFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const doImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setBusy(true);
    setImportMsg(null);
    try {
      const parsed = parseBackup(await file.text());
      if (!parsed.ok) {
        setImportMsg({ text: parsed.error, error: true });
        return;
      }
      const { backup } = parsed;
      const { added, cardsUpdated } = await mergeBackupEvents(ctx, backup);
      await updateSettings(backup.settings);
      setTheme(backup.theme);
      applyTheme(backup.theme);
      setImportMsg({
        text: `${
          added === 0
            ? 'Nothing new to import.'
            : `Imported ${added} new actions. ${cardsUpdated} cards updated.`
        } Settings restored from the backup.`,
        error: false,
      });
      loadLastExport();
    } catch {
      setImportMsg({ text: "Couldn't import. Try again.", error: true });
    } finally {
      setBusy(false);
    }
  };

  const lastExportText = lastExport
    ? new Date(lastExport).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'never';

  const running = audioSave.status === 'running';
  const allCached = cachedClips === urls.length;

  return (
    <main className={SHELL}>
      <HeaderBubble height={112}>
        <h1 className="text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em] text-header-text">
          Settings
        </h1>
      </HeaderBubble>
      <div className="mt-[52px] flex flex-col gap-2.5 px-4">
        <h2 className={SECTION}>Study</h2>
        <div className={`${PANEL} px-[18px] py-1`}>
          <Row>
            <span className="flex flex-col">
              <span className="text-[15px] font-bold">New words per day</span>
              <span className="text-[12px] text-muted">Each direction</span>
            </span>
            <span className="flex items-center">
              <StepButton
                label="Fewer new words"
                disabled={settings.newPerDay <= 0}
                onClick={() => void save({ newPerDay: settings.newPerDay - 1 })}
              >
                −
              </StepButton>
              <span
                data-testid="new-per-day"
                className="min-w-8 text-center text-[16px] font-extrabold"
              >
                {settings.newPerDay}
              </span>
              <StepButton
                label="More new words"
                disabled={settings.newPerDay >= 50}
                onClick={() => void save({ newPerDay: settings.newPerDay + 1 })}
              >
                +
              </StepButton>
            </span>
          </Row>
          <Row>
            <span className="text-[15px] font-bold">Max reviews per day</span>
            <label className="relative flex h-11 items-center">
              <span
                aria-hidden="true"
                className="rounded-[14px] bg-primary-soft px-3 py-[7px] text-[14px] font-bold text-primary"
              >
                {settings.maxReviews === null
                  ? 'Unlimited'
                  : settings.maxReviews}{' '}
                ▾
              </span>
              <select
                aria-label="Max reviews per day"
                value={settings.maxReviews ?? 'unlimited'}
                onChange={(e) =>
                  void save({
                    maxReviews:
                      e.target.value === 'unlimited'
                        ? null
                        : Number(e.target.value),
                  })
                }
                className="absolute inset-0 size-full opacity-0"
              >
                <option value="unlimited">Unlimited</option>
                {MAX_REVIEW_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </Row>
          <div className="flex flex-col gap-2 border-b border-line pt-3 pb-3.5">
            <span className="flex justify-between">
              <label htmlFor="retention" className="text-[15px] font-bold">
                Target retention
              </label>
              <span className="text-[15px] font-extrabold text-primary">
                {retentionPct}%
              </span>
            </span>
            <input
              id="retention"
              ref={slider}
              type="range"
              min={80}
              max={95}
              step={1}
              aria-label="Target retention"
              value={retentionPct}
              onChange={(e) => setRetentionDraft(Number(e.target.value))}
              className="h-11 w-full accent-primary"
            />
            <span className="text-[12px] text-muted">
              Lower means fewer reviews; higher means stronger memory.
            </span>
          </div>
          <Row>
            <span className="flex flex-col">
              <span className="text-[15px] font-bold">Daily goal</span>
              <span className="text-[12px] text-muted">
                Cards per day, practice included
              </span>
            </span>
            <span className="flex items-center">
              <StepButton
                label="Lower daily goal"
                disabled={goal <= 5}
                onClick={() => setGoal(goal - 5)}
              >
                −
              </StepButton>
              <span
                data-testid="daily-goal"
                className="min-w-8 text-center text-[16px] font-extrabold"
              >
                {goal}
              </span>
              <StepButton
                label="Higher daily goal"
                disabled={goal >= 200}
                onClick={() => setGoal(goal + 5)}
              >
                +
              </StepButton>
            </span>
          </Row>
          <SwitchRow
            label="Streak freeze"
            note="One missed day a week keeps your streak"
            on={settings.streakFreeze}
            onChange={(streakFreeze) => void save({ streakFreeze })}
          />
          <SwitchRow
            label="Autoplay word audio"
            on={settings.autoplay}
            onChange={(autoplay) => void save({ autoplay })}
          />
          <SwitchRow
            label="Type Spanish in daily review"
            note="For English → Spanish cards"
            on={settings.typeInReview}
            onChange={(typeInReview) => void save({ typeInReview })}
          />
          <SwitchRow
            label="Strict accents"
            note="Typed answers need every accent"
            on={settings.strictAccents}
            onChange={(strictAccents) => void save({ strictAccents })}
          />
          <SwitchRow
            label="Require the article"
            note="Typed nouns need el or la"
            on={settings.requireArticle}
            onChange={(requireArticle) => void save({ requireArticle })}
          />
        </div>
        {saveFailed && (
          <p role="alert" className="px-2 text-[13px] text-accent-deep">
            Couldn't save the setting.
          </p>
        )}

        <h2 className={`${SECTION} pt-1.5`}>Appearance</h2>
        <div
          className={`${PANEL} flex items-center justify-between px-[18px] py-2`}
        >
          <span id="theme-label" className="text-[15px] font-bold">
            Theme
          </span>
          <span
            role="radiogroup"
            aria-labelledby="theme-label"
            className="flex rounded-[14px] bg-primary-soft p-[3px]"
          >
            {THEMES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={theme === value}
                onClick={() => pickTheme(value)}
                className="flex h-11 items-center"
              >
                <span
                  className={`rounded-[11px] px-[11px] py-1.5 text-[13px] ${
                    theme === value
                      ? 'bg-surface font-extrabold text-primary shadow-chip'
                      : 'font-semibold text-muted'
                  }`}
                >
                  {label}
                </span>
              </button>
            ))}
          </span>
        </div>

        <h2 className={`${SECTION} pt-1.5`}>Your data</h2>
        <div className={`${PANEL} flex flex-col gap-2.5 px-[18px] py-3.5`}>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void doExport()}
              className="h-11 rounded-control bg-primary text-[14px] font-bold text-on-primary shadow-cta disabled:opacity-50"
            >
              Export progress
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
              className="h-11 rounded-control bg-primary-soft text-[14px] font-bold text-primary disabled:opacity-50"
            >
              Import progress
            </button>
            <input
              ref={fileInput}
              data-testid="import-input"
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => void doImport(e)}
            />
          </div>
          <span className="text-[12px] text-muted">
            {`Last export: ${lastExportText} · Import merges; it never deletes.`}
          </span>
          {exportFailed && (
            <p role="alert" className="text-[13px] text-accent-deep">
              Couldn't export. Try again.
            </p>
          )}
          {importMsg && (
            <p
              role={importMsg.error ? 'alert' : 'status'}
              className={`text-[13px] ${importMsg.error ? 'text-accent-deep' : 'text-ink'}`}
            >
              {importMsg.text}
            </p>
          )}
          {storagePersisted === true && (
            <span className="text-[12px] font-bold text-primary">
              <span aria-hidden="true">✓ </span>
              <span>Storage kept by the browser</span>
            </span>
          )}
          {storagePersisted === false && (
            <span className="text-[12px] font-bold text-accent-deep">
              Storage may be cleared by iOS; export regularly.
            </span>
          )}
          <span className="text-[12px] text-muted">
            {`Audio saved for offline: ${fmt(cachedClips)} of ${fmt(urls.length)} clips`}
          </span>
          {running ? (
            <div className="flex items-center justify-between gap-2">
              <span role="status" className="text-[13px] font-bold">
                {`Saving audio… ${fmt(audioSave.saved)} of ${fmt(audioSave.total)}`}
              </span>
              <button
                type="button"
                onClick={cancelAudioSave}
                className="h-11 rounded-control bg-primary-soft px-4 text-[14px] font-bold text-primary"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              {audioSave.status === 'done' && (
                <p role="status" className="text-[13px] font-bold text-primary">
                  All audio saved.
                </p>
              )}
              {audioSave.status === 'failed' && (
                <p role="alert" className="text-[13px] text-accent-deep">
                  {`Couldn't save all audio (${fmt(audioSave.saved)} of ${fmt(audioSave.total)} saved). Try again on Wi-Fi.`}
                </p>
              )}
              {!allCached && (
                <button
                  type="button"
                  onClick={startAudioSave}
                  className="h-11 rounded-control bg-primary-soft text-[14px] font-bold text-primary"
                >
                  {`Save all audio for offline (${AUDIO_TOTAL_MB} MB)`}
                </button>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className={`${PANEL} flex h-[52px] items-center justify-between px-[18px] text-left`}
        >
          <span className="text-[15px] font-bold">Add to Home Screen</span>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="text-muted"
          >
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>
      <InstallSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
      <TabBar />
    </main>
  );
}
