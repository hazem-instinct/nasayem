/** The written answer, from the model behind the Worker, out of the passages the app retrieved.
 *
 * The key never reaches the browser: the app posts the question and the retrieved passages to the
 * Worker, and the Worker asks the model and drops every sentence that does not name one of those
 * passages. When the Worker answers with nothing usable (quota, network, no grounded sentence) the
 * caller keeps its own sources-only line. Nothing here invents a source.
 */

const WORKER_URL = 'https://nasayem-ask.hazem-nasayem.workers.dev/?mode=compare';
const TIMEOUT_MS = 25_000;
/* The Worker answers 429 when this IP already asked 8 times in a minute; the window slides, so a
   second try after the wait usually lands. 503 is the model failing after its own three tries. */
const RATE_WAIT_MS = 20_000;
const BUSY_WAIT_MS = 8_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type ModelPassage = { kind: 'quran' | 'hadith'; ref: string; text: string };

export type SchoolAnswer = { school: string; text: string; ref: string; url: string };
/* why there is no written answer, when the reason is worth telling the reader */
export type AskBusy = 'rate' | 'unavailable' | null;
/* where the answer comes from, said in one small line: the verified reference, or a general
   answer with no madhhab behind it */
export type AskResult = { text: string | null; label: string; needsScholar: boolean; schools: SchoolAnswer[]; summary: string; busy: AskBusy };

const NOTHING: AskResult = { text: null, label: '', needsScholar: false, schools: [], summary: '', busy: null };

type Attempt =
    | { kind: 'ok'; data: Record<string, unknown> }
    | { kind: 'rate' }
    | { kind: 'unavailable' }
    | { kind: 'none' };

export async function askModel(question: string, passages: ModelPassage[]): Promise<AskResult> {
    /* no passages is not a reason to stay silent: the answer comes from the model's knowledge,
       and the passages are only the evidence under it. */
    if (!question.trim()) return NOTHING;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return NOTHING;

    const body = JSON.stringify({
        question: question.slice(0, 400),
        passages: passages.slice(0, 8).map((passage) => ({
            kind: passage.kind,
            ref: passage.ref,
            text: passage.text.slice(0, 900),
        })),
    });

    async function attempt(): Promise<Attempt> {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
        try {
            const response = await fetch(WORKER_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                signal: controller?.signal,
            });
            if (response.status === 429) return { kind: 'rate' };
            if (response.status >= 500) return { kind: 'unavailable' };
            if (!response.ok) return { kind: 'none' };
            return { kind: 'ok', data: (await response.json()) as Record<string, unknown> };
        } catch {
            return { kind: 'none' };
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    /* one automatic retry, and only for the two states that can clear on their own */
    let result = await attempt();
    if (result.kind === 'rate') {
        await sleep(RATE_WAIT_MS);
        result = await attempt();
        if (result.kind === 'rate') return { ...NOTHING, busy: 'rate' };
    } else if (result.kind === 'unavailable') {
        await sleep(BUSY_WAIT_MS);
        result = await attempt();
        if (result.kind === 'unavailable') return { ...NOTHING, busy: 'unavailable' };
    }
    if (result.kind !== 'ok') return NOTHING;

    const data = result.data as {
        answer?: string;
        label?: string;
        needsScholar?: boolean;
        schools?: SchoolAnswer[];
        summary?: string;
    };
    const answer = (data.answer ?? '').trim();
    const schools = Array.isArray(data.schools)
        ? data.schools
              .filter((row) => row && row.school && row.text)
              .map((row) => ({
                  school: String(row.school),
                  text: String(row.text),
                  ref: String(row.ref ?? ''),
                  url: String(row.url ?? ''),
              }))
        : [];
    /* the Worker says the ruling is not covered by a verified reference: the answer then stands
       alone, with no cards under it that would look like the evidence for it */
    return {
        text: answer.length > 20 ? answer : null,
        label: String(data.label ?? ''),
        needsScholar: data.needsScholar === true,
        schools,
        summary: String(data.summary ?? ''),
        busy: null,
    };
}
