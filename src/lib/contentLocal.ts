/** The content is inside the app itself.
 *
 *  The APK carries the hadith, the two tafsirs and the library books as files, so nothing has to
 *  be downloaded and there is no size to count. The bridge sets `window.NasayemContentLocal`
 *  before the page loads; the same fact is kept in the settings storage as well, because the page
 *  can be reloaded on its own (a pull to refresh, a restore) with no bridge call in between. */

const KEY = 'deen.content.local';

export function contentIsLocal(): boolean {
    try {
        if ((window as unknown as { NasayemContentLocal?: boolean }).NasayemContentLocal === true) {
            localStorage.setItem(KEY, 'true');
            return true;
        }
        return localStorage.getItem(KEY) === 'true';
    } catch {
        return false;
    }
}
