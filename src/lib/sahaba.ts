/** سيرة الصحابة: نص كل صحابي بفصوله ومصادره، والغلاف منظر مرسوم في الكود
 *  (سماء وأرض ونخيل وقباب) من غير صور أشخاص ولا صور من الإنترنت. */
import raw from '../data/sahaba.json';

export type Para = { text: string; sources: string[] };
export type Section = { title: string; paras: Para[] };

export type Companion = {
    id: string;
    name: string;
    full: string;
    kunya: string;
    role: string;
    years: string;
    palette: 'dawn' | 'noon' | 'dusk' | 'night' | 'cave' | 'valley' | 'dunes' | 'star';
    summary: string;
    sections: Section[];
    /** صوت راوي عادي بيقرا السيرة المكتوبة، بيتحفظ على الجهاز لما يطلبه */
    narration?: { url: string; mb: number; seconds: number };
};

export const SAHABA_NOTE = raw.note as string;
export const COMPANIONS = raw.companions as Companion[];

export const companionById = (id: string | undefined) => COMPANIONS.find((companion) => companion.id === id);

/** عدد الفصول وعدد الفقرات، لعرضه على الكارت قبل ما يفتح. */
export function companionSize(companion: Companion) {
    const paras = companion.sections.reduce((sum, section) => sum + section.paras.length, 0);
    return { chapters: companion.sections.length, paras };
}
