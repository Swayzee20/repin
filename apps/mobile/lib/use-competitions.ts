import type { CompetitionDetail, CompetitionListResponse } from "@repin/types";
import { staleBannerTime } from "@repin/validation";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { deviceTimeZone, listCompetitions } from "./competitions-api";
import { getCompetitionDetail, isCompetitionNotFound } from "./competitions-detail-api";
import { applyCancelledCompetitionToList, mergeListResponses } from "./competitions-detail-state";
import {
  clearCancelledCompetition,
  peekCancelledCompetition,
} from "./competitions-flash";
import {
  competitionsEmptyListFixture,
  competitionsListFixture,
  competitionDetailFixture,
} from "./competitions-fixtures";
import {
  getWorkoutDataRevision,
  isFresh,
  type FreshnessRecord,
} from "./data-freshness";
import { isLayoutPreview } from "./layout-preview";

export function useCompetitionsList(groupId: string | null) {
  const preview = typeof __DEV__ !== "undefined" && __DEV__ && isLayoutPreview();
  const [list, setList] = useState<CompetitionListResponse | null>(preview ? competitionsListFixture() : null);
  const [state, setState] = useState<"loading" | "error" | "ready">(preview ? "ready" : "loading");
  const [staleAt, setStaleAt] = useState<string | null>(null);
  const timeZone = deviceTimeZone();
  const generation = useRef(0);
  const listRef = useRef(list);
  listRef.current = list;
  const lastSuccessfulLoad = useRef<FreshnessRecord | null>(null);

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
    const workoutRevision = getWorkoutDataRevision();
    const key = `competitions:${groupId}:${timeZone}`;
    const pendingCancel = peekCancelledCompetition(groupId);
    if (pendingCancel && listRef.current) {
      setList(applyCancelledCompetitionToList(listRef.current, pendingCancel));
    }
    if (listRef.current && !pendingCancel && isFresh(lastSuccessfulLoad.current, key, workoutRevision)) {
      return;
    }
    const current = generation.current + 1;
    generation.current = current;
    setState((previous) => (listRef.current ? previous : "loading"));
    try {
      const [open, ended] = await Promise.all([
        listCompetitions({ groupId, state: "open", timeZone }),
        listCompetitions({ groupId, state: "ended", timeZone }),
      ]);
      if (generation.current !== current) return;
      const merged = mergeListResponses(open, ended);
      const cancelled = peekCancelledCompetition(groupId);
      if (cancelled && !merged.cancelled.some((row) => row.id === cancelled.id)) {
        setList(applyCancelledCompetitionToList(merged, cancelled));
      } else {
        setList(merged);
        if (cancelled) clearCancelledCompetition(groupId);
      }
      lastSuccessfulLoad.current = {
        key,
        loadedAt: Date.now(),
        workoutRevision,
      };
      setStaleAt(null);
      setState("ready");
    } catch {
      if (generation.current !== current) return;
      if (listRef.current) setStaleAt(staleBannerTime());
      else setState("error");
    }
  }, [groupId, preview, timeZone]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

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
  const lastSuccessfulLoad = useRef<FreshnessRecord | null>(null);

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
    const workoutRevision = getWorkoutDataRevision();
    const key = `competition:${groupId}:${competitionId}`;
    if (isFresh(lastSuccessfulLoad.current, key, workoutRevision)) return;
    const current = generation.current + 1;
    generation.current = current;
    try {
      const next = await getCompetitionDetail({ competitionId, groupId });
      if (generation.current !== current) return;
      setDetail(next);
      setNotFound(false);
      setError(null);
      lastSuccessfulLoad.current = {
        key,
        loadedAt: Date.now(),
        workoutRevision,
      };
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

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => {
    lastSuccessfulLoad.current = null;
  }, [competitionId, groupId]);

  return { detail, error, load, notFound, pending, setDetail, setPending };
}
