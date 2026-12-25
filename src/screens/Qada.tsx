import React from 'react';
import { Card, CardTitle } from '../components/ui';
import { ar } from '../lib/format';

/* الأرقام اللي بتتكتب بتتحوّل عربي-هندي زي باقي التطبيق، والقيمة بتتخزن لاتينية للحساب */
const toArabicDigits = (value: string) => value.replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);
const toLatinDigits = (value: string) => value.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
import { t, t2 } from '../lib/i18n';
import { useLocalState } from '../shim';

/** حاسبة قضاء الصلوات: سنين ما صلى × ٣٦٥ يوم × ٥ صلوات = اللي عليه،
 *  وبعدين على كام صلاة في اليوم يخلص إمتى. الحساب تقديري، والفتوى لأهل العلم. */
type State = { years: string; perDay: string };
const KEY = 'deen.qada.v1';
const DAYS_PER_YEAR = 365;
const PER_DAY = 5;

export default function Qada() {
    const [state, setState] = useLocalState<State>(KEY, { years: '', perDay: '10' });
    const years = Math.max(0, Number(state.years.replace(/[^\d.]/g, '')) || 0);
    const perDay = Math.max(1, Number(state.perDay.replace(/[^\d]/g, '')) || 1);

    const total = Math.round(years * DAYS_PER_YEAR * PER_DAY);
    const days = total > 0 ? Math.ceil(total / perDay) : 0;
    const finish = React.useMemo(() => {
        if (!days) return null;
        const date = new Date();
        date.setDate(date.getDate() + days);
        return date;
    }, [days]);

    const dateText = finish
        ? new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(finish)
        : '';

    return (
        <>
            <Card>
                <CardTitle hint={t('تقديري')}>{t('حاسبة قضاء الصلوات')}</CardTitle>
                <label className="deen-qada-field">
                    <span>{t('بقالك كام سنة ما بتصليش؟')}</span>
                    <input
                        type="text"
                        inputMode="numeric"
                        value={toArabicDigits(state.years)}
                        placeholder="٠"
                        onChange={(event) => setState({ ...state, years: toLatinDigits(event.target.value).replace(/[^0-9.]/g, '') })}
                    />
                </label>
                <label className="deen-qada-field">
                    <span>{t('بتقدر تصلي كام صلاة في اليوم دلوقتي؟')}</span>
                    <input
                        type="text"
                        inputMode="numeric"
                        value={toArabicDigits(state.perDay)}
                        onChange={(event) => setState({ ...state, perDay: toLatinDigits(event.target.value).replace(/[^0-9]/g, '') })}
                    />
                </label>
            </Card>

            <Card className="deen-next is-gold">
                <p className="deen-next-label">{t('الحساب')}</p>
                <p className="deen-qada-eq">
                    {ar(years)} {t('سنة')} × {ar(DAYS_PER_YEAR)} {t('يوم')} × {ar(PER_DAY)} {t('صلوات')} = <strong>{ar(total)}</strong> {t('صلاة')}
                </p>
                <p className="deen-qada-result">
                    {total > 0
                        ? t2(
                              `لو صليت ${ar(perDay)} في اليوم، تخلص بعد ${ar(days)} يوم — يعني حوالي ${ar(Math.round((days / 365) * 10) / 10)} سنة، وتكون خلّصت في ${dateText}.`,
                              `At ${perDay} a day you finish in ${days} days, around ${Math.round((days / 365) * 10) / 10} years, on ${dateText}.`,
                          )
                        : t('اكتب عدد السنين الأول عشان يطلعلك الحساب.')}
                </p>
                <p className="deen-qada-note">
                    {t('الحساب تقديري (٣٦٥ يوم في السنة، ٥ صلوات في اليوم)، والفتوى في القضاء وطريقته ترجع لأهل العلم.')}
                </p>
            </Card>
        </>
    );
}
