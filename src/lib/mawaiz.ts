/** قسم المواعظ: نص كامل بفصوله ومصادره، وصوت راوي عادي بيتسمع ويتنزّل أوفلاين.
 *  نفس شكل سيرة الصحابة بالحرف عشان المشغّل والتنزيل يشتغلوا زي ما هما. */
import raw from '../data/mawaiz.json';

export type MawaizPara = { text: string; sources: string[] };
export type MawaizSection = { title: string; paras: MawaizPara[] };

export type Sermon = {
    id: string;
    title: string;
    subtitle: string;
    summary: string;
    palette: 'dawn' | 'noon' | 'dusk' | 'night' | 'cave';
    sections: MawaizSection[];
    sources: string[];
    narration?: { url: string; mb: number; seconds: number };
};

export const MAWAIZ_NOTE = raw.note as string;
export const SERMONS = raw.sermons as Sermon[];

export const sermonById = (id: string | undefined) => SERMONS.find((sermon) => sermon.id === id);

export function sermonSize(sermon: Sermon) {
    const paras = sermon.sections.reduce((sum, section) => sum + section.paras.length, 0);
    return { chapters: sermon.sections.length, paras };
}

/** إجمالي وقت الصوت في القسم، بالثواني. */
export function mawaizSeconds() {
    return SERMONS.reduce((sum, sermon) => sum + (sermon.narration?.seconds ?? 0), 0);
}
