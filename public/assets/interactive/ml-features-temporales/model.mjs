export function selectFeature(data, decision, requireAvailable) {
  const candidates = data.features.filter(feature => feature.entity === decision.entity &&
    feature.event_min <= decision.decision_min && feature.event_min >= decision.decision_min - data.ttl_minutes &&
    (!requireAvailable || feature.available_min <= decision.decision_min));
  candidates.sort((a, b) => b.event_min - a.event_min || b.available_min - a.available_min || b.id - a.id);
  return candidates[0] ?? null;
}
