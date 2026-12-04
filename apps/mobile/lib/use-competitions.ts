import type { CompetitionDetail, CompetitionListResponse } from "@repin/types";
import { staleBannerTime } from "@repin/validation";
import { useCallback, useEffect, useRef, useState } from "react";

import { deviceTimeZone, listCompetitions } from "./competitions-api";
import { getCompetitionDetail, isCompetitionNotFound } from "./competitions-detail-api";
import { mergeListResponses } from "./competitions-detail-state";
import {
  competitionsEmptyListFixture,
  competitionsListFixture,
  competitionDetailFixture,
} from "./competitions-fixtures";
import { isLayoutPreview } from "./layout-preview";

export function useCompetitionsList(groupId: string | null) {
  const preview = typeof __DEV__ !== "undefined" && __DEV__ && isLayoutPreview();
  const [list, setList] = useState<CompetitionListResponse | null>(preview ? competitionsListFixture() : null);
  const [state, setState] = useState<"loading" | "error" | "ready">(preview ? "ready" : "loading");
  const [staleAt, setStaleAt] = useState<string | null>(null);
  const timeZone = deviceTimeZone();
  const generation = useRef(0);

  const load = useCallback(async () => {
    if (preview) {
      setList(competitionsListFixture());
      setState("ready");
      return;
    }
    if (!groupId) {
      setList(competitionsEmptyListFixture());
      setState("ready");
      return;
    }
    const current = generation.current + 1;
    generation.current = current;
    setState((previous) => (list ? previous : "loading"));
    try {
      const [open, ended] = await Promise.all([
        listCompetitions({ groupId, state: "open", timeZone }),
        listCompetitions({ groupId, state: "ended", timeZone }),
      ]);
      if (generation.current !== current) return;
      setList(mergeListResponses(open, ended));
      setStaleAt(null);
      setState("ready");
    } catch {
      if (generation.current !== current) return;
      if (list) setStaleAt(staleBannerTime());
      else setState("error");
    }
  }, [groupId, list, preview, timeZone]);

  useEffect(() => {
    void load();
  }, [groupId, preview, timeZone]); // eslint-disable-line react-hooks/exhaustive-deps

  return { list, load, staleAt, state, timeZone };
}

export function useCompetitionDetail(groupId: string | null, competitionId: string | null) {
  const preview = typeof __DEV__ !== "undefined" && __DEV__ && isLayoutPreview();
  const [detail, setDetail] = useState<CompetitionDetail | null>(
    preview && competitionId ? competitionDetailFixture({ id: competitionId }) : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [pending, setPending] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    if (!groupId || !competitionId) {
      setDetail(null);
      setNotFound(false);
      setError(null);
      return;
    }
    if (preview) {
      setDetail(competitionDetailFixture({ id: competitionId }));
      setNotFound(false);
      setError(null);
      return;
    }
    const current = generation.current + 1;
    generation.current = current;
    try {
      const next = await getCompetitionDetail({ competitionId, groupId });
      if (generation.current !== current) return;
      setDetail(next);
      setNotFound(false);
      setError(null);
    } catch (loadError) {
      if (generation.current !== current) return;
      if (isCompetitionNotFound(loadError)) {
        setDetail(null);
        setNotFound(true);
        setError(null);
        return;
      }
      setError(loadError instanceof Error ? loadError.message : "Couldn’t load competitions");
    }
  }, [competitionId, groupId, preview]);

  useEffect(() => {
    void load();
  }, [load]);

  return { detail, error, load, notFound, pending, setDetail, setPending };
}
