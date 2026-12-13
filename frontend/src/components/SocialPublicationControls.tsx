import React, { useEffect, useMemo, useState } from "react";
import { SecondaryButton, StableButton } from "./StableButton";
import {
  beginSocialProviderConnection,
  createSocialPublicationSchedule,
  disconnectSocialPublicationConnection,
  getSocialOAuthSession,
  listSocialPublicationConnections,
  listSocialPublicationProviders,
  listSocialPublicationSchedules,
  publishSocialPublicShop,
  selectSocialOAuthDestination,
  updateSocialPublicationSchedule,
} from "../lib/api";

type NoticeTone = "success" | "error" | "info";

type SocialPublicationControlsProps = {
  compact?: boolean;
  onNotice?: (tone: NoticeTone, text: string) => void;
};

type Connection = {
  id: number;
  provider: string;
  destination_name?: string | null;
  status?: string | null;
};

type Schedule = {
  id: number;
  enabled: boolean;
  frequency_minutes: number;
  next_run_at: string;
};

function providerLabel(provider: string): string {
  return provider === "facebook" ? "Facebook Page" : "LinkedIn Organization";
}

function newIdempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `gsn-social-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function SocialPublicationControls({
  compact = false,
  onNotice,
}: SocialPublicationControlsProps) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [oauthCandidates, setOauthCandidates] = useState<any[]>([]);
  const [oauthSession, setOauthSession] = useState<{ id: number; provider: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [frequencyMinutes, setFrequencyMinutes] = useState(1440);

  const activeConnections = useMemo(
    () => connections.filter((connection) => connection.status === "connected"),
    [connections]
  );

  function notify(tone: NoticeTone, text: string) {
    onNotice?.(tone, text);
  }

  async function refresh() {
    setLoading(true);
    try {
      const [providerResult, connectionResult, scheduleResult] = await Promise.all([
        listSocialPublicationProviders(),
        listSocialPublicationConnections(),
        listSocialPublicationSchedules(),
      ]);
      setProviders(providerResult?.providers || []);
      setConnections(connectionResult?.connections || []);
      setSchedule((scheduleResult?.schedules || [])[0] || null);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Social sharing is not ready yet.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const provider = params.get("social_oauth_provider");
    const sessionId = Number(params.get("social_oauth_session") || 0);
    if (!provider || sessionId <= 0) return;
    void getSocialOAuthSession(provider, sessionId)
      .then((result) => {
        setOauthSession({ id: sessionId, provider });
        setOauthCandidates(result?.candidates || []);
        notify("info", `Choose the ${providerLabel(provider)} to connect.`);
      })
      .catch((error) => notify("error", error instanceof Error ? error.message : "The provider connection expired."));
  }, []);

  async function connect(provider: string) {
    setBusy(true);
    try {
      const result = await beginSocialProviderConnection(provider);
      window.location.assign(result.authorization_url);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : `${providerLabel(provider)} connection is unavailable.`);
      setBusy(false);
    }
  }

  async function chooseDestination(candidate: any) {
    if (!oauthSession) return;
    setBusy(true);
    try {
      await selectSocialOAuthDestination(oauthSession.provider, {
        session_id: oauthSession.id,
        destination_id: String(candidate.id),
        destination_name: candidate.name,
      });
      setOauthSession(null);
      setOauthCandidates([]);
      const cleanedUrl = new URL(window.location.href);
      cleanedUrl.searchParams.delete("social_oauth_provider");
      cleanedUrl.searchParams.delete("social_oauth_session");
      window.history.replaceState({}, document.title, `${cleanedUrl.pathname}${cleanedUrl.search}${cleanedUrl.hash}`);
      await refresh();
      notify("success", `${providerLabel(oauthSession.provider)} connected. Automatic sharing remains off.`);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "That destination could not be connected.");
    } finally {
      setBusy(false);
    }
  }

  async function shareToAll() {
    if (!activeConnections.length) {
      notify("info", "Connect at least one Page or Organization before sharing.");
      return;
    }
    setBusy(true);
    try {
      const result = await publishSocialPublicShop({
        connection_ids: activeConnections.map((connection) => connection.id),
        idempotency_key: newIdempotencyKey(),
      });
      const confirmed = (result?.attempts || []).filter((attempt: any) => attempt.status === "confirmed").length;
      notify("success", `Share completed: ${confirmed} destination${confirmed === 1 ? "" : "s"} confirmed.`);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "The public shop share could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAutomaticSharing() {
    setBusy(true);
    try {
      if (schedule) {
        const result = await updateSocialPublicationSchedule(schedule.id, { enabled: !schedule.enabled });
        setSchedule({ ...schedule, enabled: Boolean(result.enabled) });
        notify("info", result.enabled ? "Automatic sharing enabled by your action." : "Automatic sharing paused.");
      } else {
        if (!activeConnections.length) {
          notify("info", "Connect at least one Page or Organization before scheduling.");
          return;
        }
        const result = await createSocialPublicationSchedule({
          connection_ids: activeConnections.map((connection) => connection.id),
          frequency_minutes: frequencyMinutes,
          next_run_at: new Date(Date.now() + frequencyMinutes * 60000).toISOString(),
          enabled: false,
        });
        setSchedule(result);
        notify("info", "Automatic sharing is configured but paused by default. Enable it only after acceptance.");
      }
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Automatic sharing could not be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12, padding: compact ? 12 : 14, borderRadius: 18, border: "1px solid rgba(20,52,83,0.18)", background: "linear-gradient(180deg, #F8FBFF 0%, #FFFFFF 100%)" }} data-social-publication-controls="true">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <div style={{ color: "#07172C", fontSize: compact ? 14 : 15, fontWeight: 950 }}>Public Shop sharing</div>
          <div style={{ marginTop: 4, color: "#4E6680", fontSize: 12.5, lineHeight: 1.45 }}>
            Reuses the rich “My GSN Shop” link. Each destination reports its own result.
          </div>
        </div>
        <span style={{ color: "#31506D", fontSize: 12, fontWeight: 900 }}>{activeConnections.length} connected</span>
      </div>
      {oauthCandidates.length > 0 ? (
        <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
          <div style={{ color: "#31506D", fontSize: 12, fontWeight: 800 }}>Choose a destination</div>
          {oauthCandidates.map((candidate) => (
            <SecondaryButton key={String(candidate.id)} onClick={() => void chooseDestination(candidate)} disabled={busy} fullWidth stableHeight={42}>
              {candidate.name || candidate.id}
            </SecondaryButton>
          ))}
        </div>
      ) : null}
      <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        {providers.map((provider) => (
          <SecondaryButton key={provider.provider} onClick={() => void connect(provider.provider)} disabled={busy || !provider.configured} fullWidth stableHeight={42}>
            Connect {providerLabel(provider.provider)}
          </SecondaryButton>
        ))}
        <StableButton type="button" onClick={() => void shareToAll()} disabled={busy || loading || !activeConnections.length} fullWidth stableHeight={42} debugId="shop-assets.social.share-all">
          Share to All
        </StableButton>
      </div>
      <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ display: "inline-flex", gap: 8, alignItems: "center", color: "#31506D", fontSize: 12.5, fontWeight: 850 }}>
          <input type="checkbox" checked={Boolean(schedule?.enabled)} onChange={() => void toggleAutomaticSharing()} disabled={busy || loading} />
          Automatic Sharing
        </label>
        {!schedule ? (
          <select value={frequencyMinutes} onChange={(event) => setFrequencyMinutes(Number(event.target.value))} style={{ minHeight: 36, borderRadius: 10, border: "1px solid rgba(122,152,195,0.28)", color: "#0B1F33", background: "#FFFFFF" }} aria-label="Automatic sharing frequency">
            <option value={1440}>Daily</option>
            <option value={10080}>Weekly</option>
          </select>
        ) : null}
        <span style={{ color: "#657B92", fontSize: 12 }}>
          {schedule?.enabled ? "Enabled" : "Off by default"}
        </span>
      </div>
      {connections.length > 0 ? (
        <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
          {connections.map((connection) => (
            <div key={connection.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", color: "#31506D", fontSize: 12 }}>
              <span>{providerLabel(connection.provider)}: {connection.destination_name || "Connected destination"}</span>
              <button type="button" onClick={() => void disconnectSocialPublicationConnection(connection.id).then(refresh)} disabled={busy} style={{ border: 0, background: "transparent", color: "#8D3B32", fontWeight: 800, cursor: "pointer" }}>Disconnect</button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
