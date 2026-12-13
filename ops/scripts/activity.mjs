// The "updated in the last 6 months" rule for the weekly tool check. For most tools the GitHub push date is the activity. An
// open-weight model listing ships its releases on Hugging Face, and its GitHub repo is often only a pointer that stays quiet
// while new weights come out, so for those the latest update of a model listed among the sources counts too.

// "https://huggingface.co/org/model" (a model page, not a dataset, space or file) -> "org/model"
export function hfModelId(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.host !== 'huggingface.co') return null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length !== 2 || ['datasets', 'spaces', 'api', 'docs', 'blog'].includes(parts[0])) return null;
    return parts.every(p => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(p)) ? `${parts[0]}/${parts[1]}` : null;
  } catch { return null; }
}

// The latest of the given ISO dates (YYYY-MM-DD or full timestamps), as YYYY-MM-DD; null when there is none
export function latestDate(dates) {
  const ok = dates.filter(d => d && !Number.isNaN(Date.parse(d))).map(d => String(d).slice(0, 10)).sort();
  return ok.length ? ok[ok.length - 1] : null;
}

export const monthsSince = (date, now = Date.now()) => date ? Math.round((now - Date.parse(date)) / (30 * 864e5)) : null;
