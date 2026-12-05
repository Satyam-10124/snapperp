import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  KeyRound,
  Gift,
  Lock,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Trash2,
  RefreshCw,
  LogOut,
  Plus,
  ExternalLink,
  Settings,
} from "lucide-react";
import {
  adminCreateBonusCode,
  adminCreateKingCode,
  adminMarkBonusPaid,
  adminRevokeKingCode,
  adminToggleBonusCode,
  claimOnboardingBonus,
  fetchBonusStatus,
  fetchKingAdminOverview,
  redeemKingAccessCode,
  type ActiveKingSession,
  type BonusClaimRecord,
  type KingAdminOverview,
} from "../lib/king-bonus";
import type { LiveLighterAccountState } from "../lib/lighter";
import { shortAddr } from "./Bits";

export default function KingBonusView({
  initialSection = "king",
  userId,
  walletAddress,
  kingSession,
  kingAccount,
  onOpenConnectModal,
  onKingActivated,
  onKingExit,
  onStartTrading,
}: {
  initialSection?: "king" | "bonus";
  userId: string;
  walletAddress: string | null;
  kingSession: ActiveKingSession | null;
  kingAccount: LiveLighterAccountState | null;
  onOpenConnectModal: () => void;
  onKingActivated: (session: ActiveKingSession, account: LiveLighterAccountState) => void;
  onKingExit: () => void;
  onStartTrading: () => void;
}) {
  const [section, setSection] = useState<"king" | "bonus" | "admin">(initialSection);

  // /king redemption state
  const [kingCodeInput, setKingCodeInput] = useState("");
  const [busyKing, setBusyKing] = useState(false);

  // /bonus claim state
  const [bonusCodeInput, setBonusCodeInput] = useState("");
  const [busyBonus, setBusyBonus] = useState(false);
  const [bonusClaim, setBonusClaim] = useState<BonusClaimRecord | null>(null);
  const [promoVaultReady, setPromoVaultReady] = useState(false);

  // Admin Vault Console state
  const [adminKey, setAdminKey] = useState(() => {
    try {
      return sessionStorage.getItem("snapperp_king_admin_k") || "";
    } catch {
      return "";
    }
  });
  const [overview, setOverview] = useState<KingAdminOverview | null>(null);
  const [busyAdmin, setBusyAdmin] = useState(false);

  // Admin: New King Slot form
  const [newKingCode, setNewKingCode] = useState("");
  const [newKingLabel, setNewKingLabel] = useState("");
  const [newKingAccIdx, setNewKingAccIdx] = useState("");
  const [newKingKeyIdx, setNewKingKeyIdx] = useState("42");
  const [newKingPk, setNewKingPk] = useState("");
  const [newKingAlloc, setNewKingAlloc] = useState("5.10");

  // Admin: New Bonus Code form
  const [newBonusCode, setNewBonusCode] = useState("");
  const [newBonusAmt, setNewBonusAmt] = useState("5.00");
  const [newBonusMode, setNewBonusMode] = useState<"instant" | "volume_gate">("instant");
  const [newBonusMinVol, setNewBonusMinVol] = useState("50");
  const [newBonusMaxUses, setNewBonusMaxUses] = useState("25");
  const [newBonusNote, setNewBonusNote] = useState("");

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    fetchBonusStatus(walletAddress)
      .then((s) => {
        setBonusClaim(s.claim);
        setPromoVaultReady(s.promoVaultReady);
      })
      .catch(() => {});
  }, [walletAddress]);

  async function handleRedeemKing(e: React.FormEvent) {
    e.preventDefault();
    if (!kingCodeInput.trim()) return;
    setBusyKing(true);
    try {
      const res = await redeemKingAccessCode(kingCodeInput, userId);
      onKingActivated(res.session, res.account);
      setKingCodeInput("");
      toast.success(
        `Sponsored Desk unlocked (${res.session.slot.label}) — $${res.account.collateral.toFixed(2)} Lighter ready.`
      );
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Invalid team invite code.");
    } finally {
      setBusyKing(false);
    }
  }

  async function handleClaimBonus(e: React.FormEvent) {
    e.preventDefault();
    if (!walletAddress) {
      onOpenConnectModal();
      return;
    }
    if (!bonusCodeInput.trim()) return;
    setBusyBonus(true);
    try {
      const res = await claimOnboardingBonus({
        code: bonusCodeInput.trim().toUpperCase(),
        walletAddress,
        userId,
      });
      setBonusClaim(res.claim);
      setBonusCodeInput("");
      toast.success(res.note || `Claimed $${res.claim.amountUsd.toFixed(2)} onboarding bonus.`);
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Could not claim bonus.");
    } finally {
      setBusyBonus(false);
    }
  }

  async function loadAdminOverview(keyToUse = adminKey) {
    if (!keyToUse.trim()) return;
    setBusyAdmin(true);
    try {
      const data = await fetchKingAdminOverview(keyToUse);
      setOverview(data);
      try {
        sessionStorage.setItem("snapperp_king_admin_k", keyToUse.trim());
      } catch {
        // ignore
      }
    } catch (err: unknown) {
      setOverview(null);
      toast.error((err as Error)?.message || "Admin key rejected.");
    } finally {
      setBusyAdmin(false);
    }
  }

  async function handleCreateKingSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!adminKey) return;
    setBusyAdmin(true);
    try {
      const slot = await adminCreateKingCode(adminKey, {
        code: newKingCode || undefined,
        label: newKingLabel || undefined,
        lighterAccountIndex: Number(newKingAccIdx),
        lighterApiKeyIndex: Number(newKingKeyIdx),
        apiPrivateKey: newKingPk,
        allocatedUsd: Number(newKingAlloc || 5.1),
      });
      toast.success(`Created Team Code ${slot.code} (Slot #${slot.slotNum}, withdrawals locked).`);
      setNewKingCode("");
      setNewKingLabel("");
      setNewKingAccIdx("");
      setNewKingPk("");
      await loadAdminOverview(adminKey);
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Failed to create team code");
    } finally {
      setBusyAdmin(false);
    }
  }

  async function handleCreateBonus(e: React.FormEvent) {
    e.preventDefault();
    if (!adminKey) return;
    setBusyAdmin(true);
    try {
      const created = await adminCreateBonusCode(adminKey, {
        code: newBonusCode || undefined,
        amountUsd: Number(newBonusAmt || 5),
        mode: newBonusMode,
        minVolumeUsd: Number(newBonusMinVol || 50),
        maxUses: Number(newBonusMaxUses || 25),
        note: newBonusNote,
      });
      toast.success(`Created Bonus Code ${created.code} ($${created.amountUsd.toFixed(2)} USDC).`);
      setNewBonusCode("");
      setNewBonusNote("");
      await loadAdminOverview(adminKey);
    } catch (err: unknown) {
      toast.error((err as Error)?.message || "Failed to create bonus code");
    } finally {
      setBusyAdmin(false);
    }
  }

  return (
    <div className="px-4 sm:px-5 lg:px-0 pb-28 lg:pb-8 flex flex-col gap-3.5 pt-1">
      {/* Clean 3-Way Section Switcher */}
      <div className="bg-white rounded-[20px] sticker p-1.5 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSection("king");
            window.history.replaceState({}, "", "/king");
          }}
          className={`h-10 rounded-[14px] text-xs font-black flex items-center justify-center gap-1.5 press ${
            section === "king" ? "bg-ink text-white" : "bg-ground text-ink"
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" /> Team Vault
        </button>
        <button
          type="button"
          onClick={() => {
            setSection("bonus");
            window.history.replaceState({}, "", "/bonus");
          }}
          className={`h-10 rounded-[14px] text-xs font-black flex items-center justify-center gap-1.5 press ${
            section === "bonus" ? "bg-long text-ink border-2 border-ink" : "bg-ground text-ink"
          }`}
        >
          <Gift className="w-3.5 h-3.5" /> $5 Bonus
        </button>
        <button
          type="button"
          onClick={() => setSection("admin")}
          className={`h-10 rounded-[14px] text-xs font-black flex items-center justify-center gap-1.5 press ${
            section === "admin" ? "bg-lemon text-ink border-2 border-ink" : "bg-ground text-ink"
          }`}
        >
          <Settings className="w-3.5 h-3.5" /> Admin
        </button>
      </div>

      {/* ─── SECTION 1: /king INTERNAL TEAM SPONSORED DESK ─── */}
      {section === "king" && (
        <div className="bg-white rounded-[26px] sticker p-4 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-black uppercase tracking-wider text-muted">
                Internal Team Access · /king
              </div>
              <h2 className="font-display font-bold text-[20px] leading-tight mt-0.5">
                Sponsored $5.10 Lighter Desk
              </h2>
            </div>
            <span className="chip bg-ground text-ink text-[10.5px]">
              <Lock className="w-3 h-3" /> Withdrawals Locked
            </span>
          </div>

          <p className="text-xs font-bold text-muted m-0 leading-relaxed">
            Enter your single-use team code to trade live 0%-fee Lighter perpetuals on a pre-funded
            $5.10 sub-account. Execution uses a server-side trading-only key — no personal deposit is
            needed, and withdrawals remain locked to the admin vault.
          </p>

          {kingSession ? (
            <div className="bg-ink text-white rounded-[20px] p-3.5 border-2 border-ink flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-lemon">
                    Active Sponsored Session · Slot #{kingSession.slot.slotNum} of 4
                  </div>
                  <div className="font-display font-bold text-lg">
                    {kingSession.slot.label} ({kingSession.slot.code})
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-long text-ink text-[11px] font-black">
                  LIVE 0% FEE
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white/10 rounded-xl p-2">
                  <div className="text-[10px] font-bold text-white/70">Collateral</div>
                  <div className="font-mono font-bold text-sm">
                    ${(kingAccount?.collateral ?? kingSession.slot.allocatedUsd).toFixed(2)}
                  </div>
                </div>
                <div className="bg-white/10 rounded-xl p-2">
                  <div className="text-[10px] font-bold text-white/70">Available</div>
                  <div className="font-mono font-bold text-sm text-long">
                    ${(kingAccount?.available ?? kingSession.slot.allocatedUsd).toFixed(2)}
                  </div>
                </div>
                <div className="bg-white/10 rounded-xl p-2">
                  <div className="text-[10px] font-bold text-white/70">Custody</div>
                  <div className="font-mono font-bold text-xs text-lemon">Vault Only</div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onStartTrading}
                  className="flex-1 h-11 rounded-[14px] bg-long text-ink border-2 border-ink font-display font-bold text-sm press flex items-center justify-center gap-1.5"
                >
                  Open Live Trade Deck <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onKingExit}
                  className="h-11 px-3 rounded-[14px] bg-white/15 text-white border border-white/25 font-extrabold text-xs press inline-flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Exit
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRedeemKing} className="flex flex-col gap-2.5">
              <label className="text-[11px] font-black text-muted uppercase tracking-wide">
                Team Invite Code (Max 4 Active Slots)
              </label>
              <div className="flex gap-2">
                <input
                  value={kingCodeInput}
                  onChange={(e) => setKingCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. KING-ALPHA1"
                  maxLength={24}
                  className="flex-1 h-12 px-3.5 rounded-[14px] border-2 border-ink bg-ground font-mono font-bold text-sm uppercase"
                />
                <button
                  type="submit"
                  disabled={busyKing || !kingCodeInput.trim()}
                  className="h-12 px-5 rounded-[14px] bg-lemon border-2 border-ink font-display font-bold text-sm press disabled:opacity-50"
                >
                  {busyKing ? "Checking…" : "Unlock"}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-extrabold text-muted">
            <div className="bg-ground rounded-xl p-2.5 border border-ink/15">
              <div className="text-ink font-black">Max 4 Codes</div>
              Isolated $5.10 Lighter sub-accounts.
            </div>
            <div className="bg-ground rounded-xl p-2.5 border border-ink/15">
              <div className="text-ink font-black">0.00% Fees</div>
              Full 45-market desk with native OCO stops.
            </div>
            <div className="bg-ground rounded-xl p-2.5 border border-ink/15">
              <div className="text-ink font-black">Zero Withdraw</div>
              Trading-only API keys cannot transfer funds.
            </div>
          </div>
        </div>
      )}

      {/* ─── SECTION 2: /bonus USER-CUSTODY $5.00 ONBOARDING BONUS ─── */}
      {section === "bonus" && (
        <div className="bg-white rounded-[26px] sticker p-4 flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-black uppercase tracking-wider text-muted">
                Onboarding Reward · /bonus
              </div>
              <h2 className="font-display font-bold text-[20px] leading-tight mt-0.5">
                Claim $5.00 USDC to Your Wallet
              </h2>
            </div>
            <span className="chip bg-long-tint text-long-ink text-[10.5px]">
              <ShieldCheck className="w-3 h-3" /> Self-Custody
            </span>
          </div>

          <p className="text-xs font-bold text-muted m-0 leading-relaxed">
            New traders with a connected wallet can redeem an onboarding bonus code to receive $5.00
            real USDC directly in their own wallet custody. You retain full ownership — trade it on
            Lighter (0% fee) or withdraw anytime. Limited to one claim per wallet and network.
          </p>

          {!walletAddress ? (
            <div className="bg-ground rounded-[18px] border-2 border-ink p-3.5 flex items-center justify-between gap-3">
              <div className="text-xs font-extrabold text-ink">
                Step 1: Connect or create your wallet first so the $5.00 bonus goes straight to your address.
              </div>
              <button
                type="button"
                onClick={onOpenConnectModal}
                className="shrink-0 h-10 px-4 rounded-[12px] bg-lemon border-2 border-ink font-display font-bold text-xs press"
              >
                Connect Wallet
              </button>
            </div>
          ) : bonusClaim ? (
            <div className="bg-long-tint rounded-[18px] border-2 border-ink p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-sm text-long-ink inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Bonus Claim Recorded ({bonusClaim.status})
                </span>
                <span className="font-mono font-bold text-sm">${bonusClaim.amountUsd.toFixed(2)} USDC</span>
              </div>
              <div className="text-xs font-bold text-ink/80">
                Wallet: <span className="font-mono">{shortAddr(bonusClaim.walletAddress)}</span> · Code:{" "}
                <span className="font-mono">{bonusClaim.code}</span>
              </div>
              {bonusClaim.txHash ? (
                <a
                  href={`https://basescan.org/tx/${bonusClaim.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-black underline text-ink inline-flex items-center gap-1"
                >
                  View Base USDC transfer ({bonusClaim.txHash.slice(0, 10)}…) <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <div className="text-[11px] font-bold text-muted">
                  Queued for promo vault disbursement to your connected wallet.
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleClaimBonus} className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-muted">
                <span>Recipient Wallet (Your Custody)</span>
                <span className="font-mono text-ink">{shortAddr(walletAddress)}</span>
              </div>
              <div className="flex gap-2">
                <input
                  value={bonusCodeInput}
                  onChange={(e) => setBonusCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter bonus code (e.g. WELCOME5)"
                  maxLength={24}
                  className="flex-1 h-12 px-3.5 rounded-[14px] border-2 border-ink bg-ground font-mono font-bold text-sm uppercase"
                />
                <button
                  type="submit"
                  disabled={busyBonus || !bonusCodeInput.trim()}
                  className="h-12 px-5 rounded-[14px] bg-long border-2 border-ink font-display font-bold text-sm press disabled:opacity-50"
                >
                  {busyBonus ? "Claiming…" : "Claim $5"}
                </button>
              </div>
              <div className="text-[10.5px] font-bold text-muted">
                {promoVaultReady
                  ? "Automated Base USDC promo vault is active — payouts dispatch immediately on valid claim."
                  : "Valid claims are locked immediately and queued for promo vault payout."}
              </div>
            </form>
          )}
        </div>
      )}

      {/* ─── SECTION 3: OWNER ADMIN VAULT CONSOLE ─── */}
      {section === "admin" && (
        <div className="bg-white rounded-[26px] sticker p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-black uppercase tracking-wider text-muted">
                Owner Console
              </div>
              <h2 className="font-display font-bold text-lg leading-tight">
                Vault Slots &amp; Bonus Campaigns
              </h2>
            </div>
            {overview && (
              <button
                type="button"
                onClick={() => void loadAdminOverview(adminKey)}
                className="w-8 h-8 rounded-full bg-ground border-2 border-ink flex items-center justify-center press"
                title="Refresh admin overview"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyAdmin ? "animate-spin" : ""}`} />
              </button>
            )}
          </div>

          {!overview ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadAdminOverview(adminKey);
              }}
              className="flex gap-2"
            >
              <input
                type="password"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                placeholder="Enter KING_ADMIN_KEY"
                className="flex-1 h-11 px-3 rounded-[14px] border-2 border-ink bg-ground font-mono text-xs"
              />
              <button
                type="submit"
                disabled={busyAdmin || !adminKey.trim()}
                className="h-11 px-4 rounded-[14px] bg-ink text-white font-display font-bold text-xs press"
              >
                {busyAdmin ? "Verifying…" : "Unlock"}
              </button>
            </form>
          ) : (
            <>
              {/* Active Team Slots (Max 4) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-black">
                  <span>
                    Sponsored Team Slots ({overview.activeKingCodes} / {overview.maxKingCodes} Active)
                  </span>
                  <span className="text-[10.5px] font-bold text-muted">
                    Promo Vault: {overview.promoVaultConfigured ? "Configured" : "Pending Key"}
                  </span>
                </div>

                {overview.kingCodes.length === 0 ? (
                  <div className="text-xs font-bold text-muted bg-ground rounded-xl p-3 border border-ink/15">
                    No team codes minted yet. Bind a Lighter sub-account trading key below (max 4).
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {overview.kingCodes.map((c) => (
                      <div
                        key={c.code}
                        className={`rounded-2xl border-2 border-ink p-2.5 flex items-center justify-between gap-2 text-xs ${
                          c.revoked ? "bg-ground opacity-60" : "bg-white"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-sm">
                            {c.code}{" "}
                            <span className="font-sans text-[10.5px] font-black text-muted">
                              · Slot #{c.slotNum} · {c.label}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-muted">
                            Lighter #{c.lighterAccountIndex} (Key #{c.lighterApiKeyIndex}) ·{" "}
                            {c.liveAccount
                              ? `$${c.liveAccount.collateral.toFixed(2)} live`
                              : `$${c.allocatedUsd.toFixed(2)} alloc`}{" "}
                            · {c.revoked ? "REVOKED" : c.claimed ? "CLAIMED" : "READY"}
                          </div>
                        </div>
                        {!c.revoked && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminRevokeKingCode(adminKey, c.code);
                              toast.success(`Revoked ${c.code}`);
                              await loadAdminOverview(adminKey);
                            }}
                            className="h-8 px-2.5 rounded-xl bg-short-tint text-short-ink border border-ink text-[11px] font-black press inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {overview.activeKingCodes < overview.maxKingCodes && (
                  <form
                    onSubmit={handleCreateKingSlot}
                    className="bg-ground rounded-2xl border-2 border-ink p-3 flex flex-col gap-2 mt-1"
                  >
                    <div className="text-xs font-black flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Mint New Team Slot ($5.10 Sub-Account)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={newKingCode}
                        onChange={(e) => setNewKingCode(e.target.value.toUpperCase())}
                        placeholder="Code (auto if blank)"
                        className="h-9 px-2.5 rounded-xl border border-ink bg-white font-mono text-xs"
                      />
                      <input
                        value={newKingLabel}
                        onChange={(e) => setNewKingLabel(e.target.value)}
                        placeholder="Member label (e.g. Ops #1)"
                        className="h-9 px-2.5 rounded-xl border border-ink bg-white text-xs font-bold"
                      />
                      <input
                        type="number"
                        required
                        value={newKingAccIdx}
                        onChange={(e) => setNewKingAccIdx(e.target.value)}
                        placeholder="Lighter Sub-Account Index"
                        className="h-9 px-2.5 rounded-xl border border-ink bg-white font-mono text-xs"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="number"
                          required
                          min={3}
                          max={254}
                          value={newKingKeyIdx}
                          onChange={(e) => setNewKingKeyIdx(e.target.value)}
                          placeholder="Key Idx (3-254)"
                          className="h-9 px-2 rounded-xl border border-ink bg-white font-mono text-xs"
                        />
                        <input
                          type="number"
                          step="0.1"
                          value={newKingAlloc}
                          onChange={(e) => setNewKingAlloc(e.target.value)}
                          placeholder="$5.10"
                          className="h-9 px-2 rounded-xl border border-ink bg-white font-mono text-xs"
                        />
                      </div>
                    </div>
                    <input
                      type="password"
                      required
                      value={newKingPk}
                      onChange={(e) => setNewKingPk(e.target.value)}
                      placeholder="Trading-only Lighter API Private Key hex (encrypted at rest via AES-256-GCM)"
                      className="h-9 px-2.5 rounded-xl border border-ink bg-white font-mono text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busyAdmin}
                      className="h-9 rounded-xl bg-lemon border-2 border-ink font-display font-bold text-xs press"
                    >
                      Mint Sponsored Team Code
                    </button>
                  </form>
                )}
              </div>

              {/* Bonus Campaigns */}
              <div className="flex flex-col gap-2 pt-2 border-t border-ink/15">
                <div className="text-xs font-black">
                  Onboarding Bonus Campaigns ({overview.bonusCodes.length})
                </div>

                <form
                  onSubmit={handleCreateBonus}
                  className="bg-ground rounded-2xl border-2 border-ink p-3 flex flex-col gap-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={newBonusCode}
                      onChange={(e) => setNewBonusCode(e.target.value.toUpperCase())}
                      placeholder="Bonus code (e.g. LAUNCH5)"
                      className="h-9 px-2.5 rounded-xl border border-ink bg-white font-mono text-xs"
                    />
                    <select
                      value={newBonusMode}
                      onChange={(e) => setNewBonusMode(e.target.value as "instant" | "volume_gate")}
                      className="h-9 px-2 rounded-xl border border-ink bg-white text-xs font-bold"
                    >
                      <option value="instant">Instant ($5 on claim)</option>
                      <option value="volume_gate">Volume-Gated ($5 after live vol)</option>
                    </select>
                    <input
                      type="number"
                      step="0.5"
                      value={newBonusAmt}
                      onChange={(e) => setNewBonusAmt(e.target.value)}
                      placeholder="Amount USD ($5)"
                      className="h-9 px-2.5 rounded-xl border border-ink bg-white font-mono text-xs"
                    />
                    <input
                      type="number"
                      value={newBonusMaxUses}
                      onChange={(e) => setNewBonusMaxUses(e.target.value)}
                      placeholder="Max claims (25)"
                      className="h-9 px-2.5 rounded-xl border border-ink bg-white font-mono text-xs"
                    />
                  </div>
                  {newBonusMode === "volume_gate" && (
                    <input
                      type="number"
                      value={newBonusMinVol}
                      onChange={(e) => setNewBonusMinVol(e.target.value)}
                      placeholder="Min live volume USD (e.g. 50)"
                      className="h-9 px-2.5 rounded-xl border border-ink bg-white font-mono text-xs"
                    />
                  )}
                  <input
                    value={newBonusNote}
                    onChange={(e) => setNewBonusNote(e.target.value)}
                    placeholder="Campaign note (optional)"
                    className="h-9 px-2.5 rounded-xl border border-ink bg-white text-xs font-bold"
                  />
                  <button
                    type="submit"
                    disabled={busyAdmin}
                    className="h-9 rounded-xl bg-long border-2 border-ink font-display font-bold text-xs press"
                  >
                    Create $5 Bonus Code
                  </button>
                </form>

                {overview.bonusCodes.map((b) => (
                  <div
                    key={b.code}
                    className="rounded-xl border border-ink/25 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold">{b.code}</span> · ${b.amountUsd.toFixed(2)} ·{" "}
                      {b.mode === "volume_gate" ? `Vol >= $${b.minVolumeUsd}` : "Instant"} ·{" "}
                      <span className="font-mono">
                        {b.usesCount}/{b.maxUses}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminToggleBonusCode(adminKey, b.code, !b.active);
                        await loadAdminOverview(adminKey);
                      }}
                      className={`px-2.5 py-0.5 rounded-full border border-ink text-[10.5px] font-black ${
                        b.active ? "bg-long-tint text-long-ink" : "bg-ground text-muted"
                      }`}
                    >
                      {b.active ? "Active" : "Paused"}
                    </button>
                  </div>
                ))}

                {overview.bonusClaims.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-2">
                    <div className="text-xs font-black">Recent Claims ({overview.bonusClaims.length})</div>
                    {overview.bonusClaims.map((cl) => (
                      <div
                        key={cl.id}
                        className="rounded-xl border border-ink/20 bg-ground px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono">{shortAddr(cl.walletAddress)}</span> · {cl.code} · $
                          {cl.amountUsd.toFixed(2)} · <strong>{cl.status}</strong>
                        </div>
                        {cl.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={async () => {
                              const tx = window.prompt("Paste Base USDC payout tx hash (optional):") || "";
                              await adminMarkBonusPaid(adminKey, cl.id, tx);
                              toast.success("Marked claim as PAID.");
                              await loadAdminOverview(adminKey);
                            }}
                            className="shrink-0 px-2 py-0.5 rounded-lg bg-long border border-ink text-[10.5px] font-black"
                          >
                            Mark Paid
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
