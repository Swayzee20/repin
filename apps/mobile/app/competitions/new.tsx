import { competitionOwnerFirstName, competitionsCopy, requestSentToast } from "@repin/validation";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";

import {
  createCompetition,
  deviceTimeZone,
  editCompetitionPrefill,
  fetchCompetitionFormContext,
} from "../../lib/competitions-api";
import { listViewerRole, ownerDisplayNameFromList } from "../../lib/competitions-detail-state";
import {
  competitionFormPayload,
  draftFromCompetition,
  emptyCompetitionForm,
  validateCompetitionForm,
  type CompetitionFormDraft,
  type CompetitionFormLimits,
  type CompetitionFormRole,
} from "../../lib/competitions-form-state";
import { readCommunityPostParam } from "../../lib/community-selection";
import { isLayoutPreview } from "../../lib/layout-preview";
import { CompetitionForm } from "../../ui/competitions/form";
import { CompetitionsToast } from "../../ui/competitions/toast";
import { useMainTabs } from "../../ui/main-tabs-context";

export default function NewCompetitionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    editId?: string | string[];
    groupId?: string | string[];
    ownerName?: string | string[];
    role?: string | string[];
  }>();
  const { selectedGroupId } = useMainTabs();
  const groupId = readCommunityPostParam(params.groupId) ?? selectedGroupId;
  const editId = readCommunityPostParam(params.editId);
  const ownerNameParam = readCommunityPostParam(params.ownerName);
  const roleParam = readCommunityPostParam(params.role);
  const [ownerFirstName, setOwnerFirstName] = useState(() => competitionOwnerFirstName(ownerNameParam));
  const timeZone = deviceTimeZone();
  const now = new Date();
  const preview = typeof __DEV__ !== "undefined" && __DEV__ && isLayoutPreview();
  const [draft, setDraft] = useState<CompetitionFormDraft>(() => emptyCompetitionForm(now, timeZone));
  const [limits, setLimits] = useState<CompetitionFormLimits>({
    nextRequestAllowedDay: null,
    openCount: 0,
    pendingCount: 0,
  });
  const [role, setRole] = useState<CompetitionFormRole>(roleParam === "owner" ? "owner" : "member");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!groupId || preview) return;
    void (async () => {
      try {
        const context = await fetchCompetitionFormContext({ groupId, timeZone });
        setLimits({
          nextRequestAllowedDay: context.nextRequestAllowedDay,
          openCount: context.openCount,
          pendingCount: context.pendingCount,
        });
        setRole(context.viewerRole === "owner" || listViewerRole(context.list) === "owner" ? "owner" : "member");
        let ownerDisplayName = context.ownerDisplayName
          ?? ownerDisplayNameFromList(context.list)
          ?? ownerNameParam;
        if (editId) {
          const detail = await editCompetitionPrefill({ competitionId: editId, groupId });
          setDraft(draftFromCompetition(detail, timeZone));
          if (detail.viewer.role === "owner") setRole("owner");
          ownerDisplayName = detail.ownerDisplayName ?? ownerDisplayName;
        }
        setOwnerFirstName(competitionOwnerFirstName(ownerDisplayName));
      } catch {
        // Submit still talks to the server; the form stays usable.
      }
    })();
  }, [editId, groupId, ownerNameParam, preview, timeZone]);

  const submit = async () => {
    if (savingRef.current) return;
    const invalid = validateCompetitionForm(draft, timeZone, new Date());
    if (invalid) {
      setError(invalid);
      return;
    }
    if (preview || !groupId) {
      setToast(role === "owner" ? competitionsCopy["TST-06"] : requestSentToast(ownerFirstName));
      router.back();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await createCompetition(groupId, competitionFormPayload(draft, timeZone));
      setToast(role === "owner" ? competitionsCopy["TST-06"] : requestSentToast(ownerFirstName));
      router.back();
    } catch (saveError) {
      savingRef.current = false;
      setError(saveError instanceof Error ? saveError.message : competitionsCopy["ST-05"]);
      setSaving(false);
    }
  };

  return (
    <>
      <CompetitionForm
        draft={draft}
        error={error}
        limits={limits}
        now={now}
        onChange={setDraft}
        onClose={() => router.back()}
        onSubmit={() => void submit()}
        ownerFirstName={ownerFirstName}
        role={role}
        saving={saving}
        timeZone={timeZone}
      />
      <CompetitionsToast
        contained
        message={toast ?? ""}
        onClear={() => setToast(null)}
        visible={Boolean(toast)}
      />
    </>
  );
}
