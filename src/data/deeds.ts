/** أعمال اليوم في «إنجازاتي»: كل عمل ووقته المرتبط بمواقيت الصلاة بتاعت المستخدم.
 *
 *  قاعدة ثابتة: أي فضل مكتوب لازم يكون بمصدره (كتاب من غير رقم حديث)، وأي عمل
 *  مش ثابت فيه فضل معيّن بيتكتب من غير أي نسبة.
 *  الأعمال كلها قابلة للتعديل والحذف والإضافة من المستخدم، والوقت بيتحسب من مواقيته هو.
 */
import type { PrayerKey } from '../lib/prayer';

export type DeedWhen =
    | { kind: 'lastThird' }
    | { kind: 'prayer'; key: PrayerKey; offsetMin?: number }
    | { kind: 'fixed'; minutes: number };

export type Deed = { id: string; title: string; when: DeedWhen; note?: string; custom?: boolean };

export const DEFAULT_DEEDS: Deed[] = [
    { id: 'qiyam', title: 'قيام الليل', when: { kind: 'lastThird' }, note: 'صحيح مسلم: «أفضل الصلاة بعد المفروضة صلاة الليل»' },
    { id: 'fajr', title: 'صلاة الفجر', when: { kind: 'prayer', key: 'fajr' } },
    { id: 'wake-adhkar', title: 'أذكار الاستيقاظ', when: { kind: 'prayer', key: 'fajr' }, note: 'صحيح البخاري: «كان إذا استيقظ مسح النوم عن وجهه بيده»' },
    { id: 'morning-adhkar', title: 'أذكار الصباح', when: { kind: 'prayer', key: 'fajr', offsetMin: 20 }, note: 'حصن المسلم — باب أذكار الصباح والمساء' },
    { id: 'duha', title: 'صلاة الضحى', when: { kind: 'prayer', key: 'sunrise', offsetMin: 30 }, note: 'صحيح مسلم: كان النبي ﷺ يصلي الضحى' },
    { id: 'dhuhr', title: 'صلاة الظهر', when: { kind: 'prayer', key: 'dhuhr' } },
    { id: 'asr', title: 'صلاة العصر', when: { kind: 'prayer', key: 'asr' } },
    { id: 'waqia', title: 'قراءة سورة الواقعة', when: { kind: 'prayer', key: 'asr', offsetMin: 30 } },
    { id: 'evening-adhkar', title: 'أذكار المساء', when: { kind: 'prayer', key: 'maghrib', offsetMin: -60 }, note: 'حصن المسلم — باب أذكار الصباح والمساء' },
    { id: 'maghrib', title: 'صلاة المغرب', when: { kind: 'prayer', key: 'maghrib' } },
    { id: 'isha', title: 'صلاة العشاء', when: { kind: 'prayer', key: 'isha' } },
    { id: 'witr', title: 'صلاة الوتر', when: { kind: 'prayer', key: 'isha', offsetMin: 60 }, note: 'صحيح البخاري: «اجعلوا آخر صلاتكم بالليل وترًا»' },
    { id: 'sleep-adhkar', title: 'أذكار النوم', when: { kind: 'prayer', key: 'isha', offsetMin: 120 }, note: 'حصن المسلم — باب أذكار النوم' },
];

/** دقائق من منتصف الليل لوقت العمل، محسوبة من مواقيت اليوم نفسه */
export function deedMinutes(when: DeedWhen, times: Record<PrayerKey, number>, lastThirdHour: number) {
    if (when.kind === 'fixed') return when.minutes;
    if (when.kind === 'lastThird') return Math.round(((lastThirdHour % 24) + 24) % 24 * 60);
    const base = times[when.key];
    const hours = base + (when.offsetMin ?? 0) / 60;
    return Math.round(((hours % 24) + 24) % 24 * 60);
}

/** ترتيب أعمال اليوم بترتيب وقتها */
export function sortDeeds(deeds: Deed[], times: Record<PrayerKey, number>, lastThirdHour: number) {
    return deeds
        .map((deed) => ({ deed, minutes: deedMinutes(deed.when, times, lastThirdHour) }))
        .sort((a, b) => a.minutes - b.minutes);
}
