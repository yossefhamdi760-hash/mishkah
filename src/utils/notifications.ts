import { computePrayerSummary, formatTimeAr, readSavedCityLocation } from './prayerHelper'

const PREFS_KEY = 'mishkah-notifications-v1'
const SENT_KEY = 'mishkah-notifications-sent-v1'

export interface NotificationPrefs {
  enabled: boolean
  prayerTimes: boolean
  morningAdhkar: boolean
  eveningAdhkar: boolean
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  prayerTimes: true,
  morningAdhkar: true,
  eveningAdhkar: true,
}

export function isNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationsSupported()) return 'unsupported'
  return Notification.permission
}

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      return { ...DEFAULT_NOTIFICATION_PREFS, ...(JSON.parse(raw) as Partial<NotificationPrefs>) }
    }
  } catch {
    // ignore
  }
  return DEFAULT_NOTIFICATION_PREFS
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
    window.dispatchEvent(new Event('mishkah:notifications-updated'))
  } catch {
    // ignore
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationsSupported()) return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  try {
    const result = await Notification.requestPermission()
    return result
  } catch {
    return 'default'
  }
}

export async function showMishkahNotification(
  title: string,
  body: string,
  options?: { tag?: string; section?: string }
): Promise<boolean> {
  if (!isNotificationsSupported() || Notification.permission !== 'granted') return false
  const notifOptions: NotificationOptions = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: options?.tag || 'mishkah-alert',
    dir: 'rtl',
    lang: 'ar',
    data: {
      url: options?.section ? `/?section=${options.section}` : '/',
      section: options?.section || 'home',
    },
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready.catch(() => null)
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, notifOptions)
        return true
      }
    }
    new Notification(title, notifOptions)
    return true
  } catch {
    return false
  }
}

function getTodayDateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function loadSentMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SENT_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, string>
    const today = getTodayDateKey()
    // Keep only today's sent records
    const pruned: Record<string, string> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (v === today) pruned[k] = v
    }
    return pruned
  } catch {
    return {}
  }
}

function markSent(id: string): void {
  const map = loadSentMap()
  map[id] = getTodayDateKey()
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify(map))
  } catch {
    // ignore
  }
}

function wasSentToday(id: string): boolean {
  const map = loadSentMap()
  return map[id] === getTodayDateKey()
}

export function checkAndFireScheduledNotifications(now = new Date()): void {
  if (!isNotificationsSupported() || Notification.permission !== 'granted') return
  const prefs = loadNotificationPrefs()
  if (!prefs.enabled) return

  const loc = readSavedCityLocation()
  const summary = computePrayerSummary(loc, now)
  const nowMs = now.getTime()

  // Prayer time alerts: trigger within 2 minutes of prayer start
  if (prefs.prayerTimes) {
    const prayers: Array<{ id: string; label: string; time: Date }> = [
      { id: 'fajr', label: 'الفجر', time: summary.pt.fajr },
      { id: 'dhuhr', label: 'الظهر', time: summary.pt.dhuhr },
      { id: 'asr', label: 'العصر', time: summary.pt.asr },
      { id: 'maghrib', label: 'المغرب', time: summary.pt.maghrib },
      { id: 'isha', label: 'العشاء', time: summary.pt.isha },
    ]
    for (const p of prayers) {
      const diffMs = nowMs - p.time.getTime()
      const key = `prayer-${p.id}`
      if (diffMs >= 0 && diffMs < 120_000 && !wasSentToday(key)) {
        markSent(key)
        void showMishkahNotification(
          `حان الآن موعد صلاة ${p.label}`,
          `${loc.name} · ${formatTimeAr(p.time)} — أقم صلاتك تنعم بسكينة قلبك.`,
          { tag: key, section: 'prayer' }
        )
      }
    }
  }

  // Morning Adhkar: ~20 minutes after Fajr
  if (prefs.morningAdhkar) {
    const morningStart = summary.pt.fajr.getTime() + 20 * 60_000
    const diffMs = nowMs - morningStart
    if (diffMs >= 0 && diffMs < 15 * 60_000 && !wasSentToday('adhkar-morning')) {
      markSent('adhkar-morning')
      void showMishkahNotification(
        'وقت أذكار الصباح',
        'ابدأ يومك بحصن الذكر والطمأنينة في محراب الأذكار.',
        { tag: 'adhkar-morning', section: 'adhkar' }
      )
    }
  }

  // Evening Adhkar: ~15 minutes after Asr
  if (prefs.eveningAdhkar) {
    const eveningStart = summary.pt.asr.getTime() + 15 * 60_000
    const diffMs = nowMs - eveningStart
    if (diffMs >= 0 && diffMs < 15 * 60_000 && !wasSentToday('adhkar-evening')) {
      markSent('adhkar-evening')
      void showMishkahNotification(
        'وقت أذكار المساء',
        'دقائق هادئة قبل الغروب تحفظ يومك وتشرح صدرك.',
        { tag: 'adhkar-evening', section: 'adhkar' }
      )
    }
  }
}
