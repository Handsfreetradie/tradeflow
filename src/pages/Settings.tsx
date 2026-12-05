import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { UserPlus, Users as UsersIcon, Building2, Upload, Trash2, FileSpreadsheet, CalendarDays, Mail, FileUp, Package, Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SuppliersCard } from '@/components/stock/SuppliersCard'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useTeamStore, type TeamMember } from '@/lib/store/team-store'
import { useBusinessSettings } from '@/lib/store/business-settings-store'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useActiveBusiness } from '@/lib/auth/ActiveBusinessProvider'
import { formatMoney, gpToMarkup, markupToGp, withMarkup } from '@/lib/utils'
import { getExistingSubscription, isPushSupported, subscribeToPush, unsubscribeFromPush } from '@/lib/push/subscribe'
import { createUser } from '@/lib/api/createUser'
import { deleteUser } from '@/lib/api/deleteUser'
import { connectGmail, disconnectGmail, EMAIL_CHECK_INTERVAL_OPTIONS, getEmailConnectionStatus, setEmailCheckInterval, type EmailConnectionStatus } from '@/lib/api/email'

function BusinessCard() {
  const { settings, loading, updateSettings, uploadLogo } = useBusinessSettings()
  const [name, setName] = useState(settings.businessName)
  const [abn, setAbn] = useState(settings.abn)
  const [licenceNumber, setLicenceNumber] = useState(settings.licenceNumber)
  const [isGstRegistered, setIsGstRegistered] = useState(settings.isGstRegistered)
  const [bankAccountName, setBankAccountName] = useState(settings.bankAccountName)
  const [bankBsb, setBankBsb] = useState(settings.bankBsb)
  const [bankAccountNumber, setBankAccountNumber] = useState(settings.bankAccountNumber)
  const [savingName, setSavingName] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setName(settings.businessName)
    setAbn(settings.abn)
    setLicenceNumber(settings.licenceNumber)
    setIsGstRegistered(settings.isGstRegistered)
    setBankAccountName(settings.bankAccountName)
    setBankBsb(settings.bankBsb)
    setBankAccountNumber(settings.bankAccountNumber)
  }, [settings])

  const dirty =
    name !== settings.businessName ||
    abn !== settings.abn ||
    licenceNumber !== settings.licenceNumber ||
    isGstRegistered !== settings.isGstRegistered ||
    bankAccountName !== settings.bankAccountName ||
    bankBsb !== settings.bankBsb ||
    bankAccountNumber !== settings.bankAccountNumber

  const saveDetails = async () => {
    setSavingName(true)
    try {
      await updateSettings({ businessName: name, abn, licenceNumber, isGstRegistered, bankAccountName, bankBsb, bankAccountNumber })
      toast.success('Business details updated')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSavingName(false)
    }
  }

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file')
      return
    }
    setUploading(true)
    try {
      await uploadLogo(file)
      toast.success('Logo updated — it will now show on your quotes and invoices')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to upload logo')
    } finally {
      setUploading(false)
    }
  }

  if (loading) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 className="size-4 text-muted-foreground" />
          Business
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary/40">
            {settings.logoUrl ? (
              <img src={settings.logoUrl} alt="Business logo" className="size-full object-contain" />
            ) : (
              <span className="text-xs text-muted-foreground">No logo</span>
            )}
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFile(file)
                e.target.value = ''
              }}
            />
            <Button variant="secondary" size="sm" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
              <Upload />
              {uploading ? 'Uploading…' : 'Upload logo'}
            </Button>
            <p className="mt-1.5 text-xs text-muted-foreground">Shows on your quotes and invoices automatically.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Business name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">ABN (optional)</label>
            <Input value={abn} onChange={(e) => setAbn(e.target.value)} className="mt-1" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Electrical licence number</label>
            <Input value={licenceNumber} onChange={(e) => setLicenceNumber(e.target.value)} placeholder="e.g. EC12345" className="mt-1" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">GST registered</label>
            <Select value={isGstRegistered ? 'yes' : 'no'} onValueChange={(v) => setIsGstRegistered(v === 'yes')}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">Yes — registered for GST</SelectItem>
                <SelectItem value="no">No — not registered</SelectItem>
              </SelectContent>
            </Select>
            <p className="mt-1 text-xs text-muted-foreground">Controls whether invoices/quotes can charge GST, and whether BAS reporting shows up in Reports.</p>
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <p className="text-sm font-medium">Bank details</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Shown on invoices so customers know where to pay.</p>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Account name</label>
              <Input value={bankAccountName} onChange={(e) => setBankAccountName(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">BSB</label>
              <Input value={bankBsb} onChange={(e) => setBankBsb(e.target.value)} placeholder="000-000" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Account number</label>
              <Input value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} className="mt-1" />
            </div>
          </div>
        </div>
        {dirty && (
          <Button size="sm" disabled={savingName} onClick={saveDetails}>
            {savingName ? 'Saving…' : 'Save details'}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function QuoteDefaultsCard() {
  const { settings, loading, updateSettings } = useBusinessSettings()
  const [terms, setTerms] = useState(settings.defaultQuoteTerms)
  const [exclusions, setExclusions] = useState(settings.defaultQuoteExclusions)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setTerms(settings.defaultQuoteTerms)
    setExclusions(settings.defaultQuoteExclusions)
  }, [settings.defaultQuoteTerms, settings.defaultQuoteExclusions])

  const dirty = terms !== settings.defaultQuoteTerms || exclusions !== settings.defaultQuoteExclusions

  const save = async () => {
    setSaving(true)
    try {
      await updateSettings({ defaultQuoteTerms: terms, defaultQuoteExclusions: exclusions })
      toast.success('Quote defaults updated')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileSpreadsheet className="size-4 text-muted-foreground" />
          Quote Defaults
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Pre-fills every new quote — you can still change or add to it on any individual quote.
        </p>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Default terms</label>
          <textarea
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            rows={2}
            className="mt-1 w-full resize-none rounded-lg border border-input bg-white p-3 text-sm shadow-subtle placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">Default exclusions</label>
          <textarea
            value={exclusions}
            onChange={(e) => setExclusions(e.target.value)}
            rows={2}
            placeholder="e.g. Excludes council permits, asbestos removal, making good of walls/ceilings."
            className="mt-1 w-full resize-none rounded-lg border border-input bg-white p-3 text-sm shadow-subtle placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        {dirty && (
          <Button size="sm" disabled={saving} onClick={save}>
            {saving ? 'Saving…' : 'Save defaults'}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function MaterialsMarkupCard() {
  const { settings, loading, updateSettings } = useBusinessSettings()
  const round2 = (n: number) => String(Math.round(n * 100) / 100)
  const [markup, setMarkup] = useState(round2(settings.materialsMarkupPercent))
  const [gp, setGp] = useState(round2(markupToGp(settings.materialsMarkupPercent)))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setMarkup(round2(settings.materialsMarkupPercent))
    setGp(round2(markupToGp(settings.materialsMarkupPercent)))
  }, [settings.materialsMarkupPercent])

  // GP% and markup are two ways of saying the same margin — edit either and the other follows.
  const editMarkup = (v: string) => {
    setMarkup(v)
    const n = Number(v)
    if (v.trim() !== '' && Number.isFinite(n) && n >= 0) setGp(round2(markupToGp(n)))
  }
  const editGp = (v: string) => {
    setGp(v)
    const n = Number(v)
    if (v.trim() !== '' && Number.isFinite(n) && n >= 0 && n < 100) setMarkup(round2(gpToMarkup(n)))
  }

  const value = Number(markup)
  const valid = markup.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= 1000
  const dirty = valid && Math.round(value * 100) / 100 !== Math.round(settings.materialsMarkupPercent * 100) / 100

  const save = async () => {
    setSaving(true)
    try {
      await updateSettings({ materialsMarkupPercent: Math.round(value * 100) / 100 })
      toast.success('Margin updated')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Package className="size-4 text-muted-foreground" />
          Materials margin
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Your products list holds what <span className="font-medium text-foreground">you pay</span>. This margin is added on top when you put a product on a quote or invoice.
          Your employees never see prices or margin.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">GP (%)</label>
            <Input type="number" min="0" max="99" step="0.5" value={gp} onChange={(e) => editGp(e.target.value)} className="mt-1 w-28" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Markup (%)</label>
            <Input type="number" min="0" max="1000" step="0.5" value={markup} onChange={(e) => editMarkup(e.target.value)} className="mt-1 w-28" />
          </div>
          {dirty && (
            <Button size="sm" disabled={saving} onClick={save}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          GP is the share of the sell price you keep; markup is the amount added to your cost. A 30% markup is only a 23% GP.
        </p>
        {valid && (
          <p className="text-xs text-muted-foreground">
            Example: a $10.00 part is sold at <span className="font-medium text-foreground">{formatMoney(withMarkup(10, value))}</span>,
            so you keep <span className="font-medium text-foreground">{formatMoney(withMarkup(10, value) - 10)}</span>.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

/** Off switch for the Gmail connection card (Google keys are set in Supabase). */
const GMAIL_INTEGRATION_LIVE = true

function EmailIntegrationCard() {
  const [status, setStatus] = useState<EmailConnectionStatus | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const load = () => {
    getEmailConnectionStatus().then(setStatus)
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const gmail = params.get('gmail')
    if (gmail === 'connected') {
      toast.success('Gmail connected — new emails will be checked automatically')
      load()
    } else if (gmail === 'error') {
      toast.error("Couldn't connect Gmail — try again")
    }
    if (gmail) {
      params.delete('gmail')
      params.delete('reason')
      const search = params.toString()
      window.history.replaceState({}, '', `${window.location.pathname}${search ? `?${search}` : ''}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const connect = async () => {
    setConnecting(true)
    try {
      const url = await connectGmail()
      window.location.href = url
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start Google sign-in')
      setConnecting(false)
    }
  }

  const changeInterval = async (value: string) => {
    const minutes = Number(value)
    const previous = status
    setStatus((s) => (s ? { ...s, checkIntervalMinutes: minutes } : s))
    try {
      await setEmailCheckInterval(minutes)
      toast.success(minutes === 0 ? 'Email checking paused' : 'Email check frequency saved')
    } catch (e) {
      setStatus(previous)
      toast.error(e instanceof Error ? e.message : 'Could not save that')
    }
  }

  const disconnect = async () => {
    setDisconnecting(true)
    try {
      await disconnectGmail()
      toast.success('Gmail disconnected')
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not disconnect')
    } finally {
      setDisconnecting(false)
    }
  }

  if (!GMAIL_INTEGRATION_LIVE) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="size-4 text-muted-foreground" />
            Email
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Coming soon</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">Connect your Gmail so TradeFlow can flag emails that need a reply.</p>
            <Button size="sm" disabled>
              Connect Gmail
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!status) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="size-4 text-muted-foreground" />
          Email
        </CardTitle>
      </CardHeader>
      <CardContent>
        {status.connected ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Connected to {status.googleEmail}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  New emails are checked automatically — flagged ones show up on your dashboard.
                </p>
              </div>
              <Button variant="secondary" size="sm" disabled={disconnecting} onClick={disconnect}>
                Disconnect
              </Button>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
              <div>
                <p className="text-sm font-medium">How often to check</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Checking less often uses less AI. Pause it to stop checking completely.</p>
              </div>
              <Select value={String(status.checkIntervalMinutes)} onValueChange={changeInterval}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EMAIL_CHECK_INTERVAL_OPTIONS.map((o) => (
                    <SelectItem key={o.minutes} value={String(o.minutes)}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">Connect your Gmail so TradeFlow can flag emails that need a reply.</p>
            <Button size="sm" disabled={connecting} onClick={connect}>
              Connect Gmail
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function PhoneNotificationsCard() {
  const [supported] = useState(() => isPushSupported())
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supported) return
    getExistingSubscription().then((sub) => setOn(!!sub))
  }, [supported])

  const toggle = async () => {
    setBusy(true)
    try {
      if (on) {
        await unsubscribeFromPush()
        setOn(false)
        toast.success('Phone notifications off for this device')
      } else {
        await subscribeToPush()
        setOn(true)
        toast.success("Notifications on — you'll get a ping when a website quote request comes in")
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not change notifications')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="size-4 text-muted-foreground" />
          Phone notifications
        </CardTitle>
      </CardHeader>
      <CardContent>
        {supported ? (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              {on
                ? 'This device gets a ping when a new website quote request arrives.'
                : 'Get a ping on this device when a new website quote request arrives.'}
            </p>
            <Button size="sm" variant={on ? 'secondary' : 'primary'} disabled={busy || on === null} onClick={toggle}>
              {on ? 'Turn off' : 'Turn on'}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            This device can't do push notifications. On iPhone, add TradeFlow to your Home Screen first (Share, then Add to Home Screen),
            then open it from there and come back to this page.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function ImportDataCard() {
  const navigate = useNavigate()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileUp className="size-4 text-muted-foreground" />
          Import data
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">Bring in historical customers, expenses, or a supplier price list from a CSV export.</p>
          <Button variant="secondary" size="sm" onClick={() => navigate('/import')}>
            Import CSV
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function RateInput({ member }: { member: TeamMember }) {
  const { updateRate } = useTeamStore()
  const [value, setValue] = useState(member.hourlyRate?.toString() ?? '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setValue(member.hourlyRate?.toString() ?? '')
  }, [member.hourlyRate])

  const save = async () => {
    const parsed = value.trim() === '' ? null : Number(value)
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
      setValue(member.hourlyRate?.toString() ?? '')
      return
    }
    if (parsed === member.hourlyRate) return
    setSaving(true)
    try {
      await updateRate(member.id, parsed)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save rate')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      <span>$</span>
      <Input
        type="number"
        min="0"
        step="0.01"
        value={value}
        placeholder="0.00"
        disabled={saving}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        className="h-7 w-20 px-1.5 text-xs"
      />
      <span>/hr</span>
    </div>
  )
}

const TRADE_ROLES = [
  'Licensed Electrician',
  'Apprentice (1st Year)',
  'Apprentice (2nd Year)',
  'Apprentice (3rd Year)',
  'Apprentice (4th Year)',
  'Labourer',
  'Supervisor',
  'Office/Admin',
]

function TradeRoleSelect({ member }: { member: TeamMember }) {
  const { updateTradeRole } = useTeamStore()

  return (
    <Select
      value={member.tradeRole || 'unset'}
      onValueChange={(v) => updateTradeRole(member.id, v === 'unset' ? '' : v).catch((e) => toast.error(e instanceof Error ? e.message : 'Failed to save'))}
    >
      <SelectTrigger className="h-7 w-40 text-xs">
        <SelectValue placeholder="Set role..." />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="unset">Not set</SelectItem>
        {TRADE_ROLES.map((r) => (
          <SelectItem key={r} value={r}>
            {r}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function daysFromHours(hours: number, weeklyHours: number) {
  const hoursPerDay = weeklyHours / 5
  return hoursPerDay > 0 ? hours / hoursPerDay : 0
}

function EmploymentDialog({ member }: { member: TeamMember }) {
  const { updateEmployment } = useTeamStore()
  const [open, setOpen] = useState(false)
  const [employmentType, setEmploymentType] = useState(member.employmentType)
  const [weeklyHours, setWeeklyHours] = useState(member.weeklyHours.toString())
  const [startDate, setStartDate] = useState(member.employmentStartDate ?? '')
  const [annualOpeningDays, setAnnualOpeningDays] = useState(String(daysFromHours(member.annualLeaveOpeningHours, member.weeklyHours)))
  const [sickOpeningDays, setSickOpeningDays] = useState(String(daysFromHours(member.sickLeaveOpeningHours, member.weeklyHours)))
  const [saving, setSaving] = useState(false)

  const openDialog = () => {
    setEmploymentType(member.employmentType)
    setWeeklyHours(member.weeklyHours.toString())
    setStartDate(member.employmentStartDate ?? '')
    setAnnualOpeningDays(String(daysFromHours(member.annualLeaveOpeningHours, member.weeklyHours)))
    setSickOpeningDays(String(daysFromHours(member.sickLeaveOpeningHours, member.weeklyHours)))
    setOpen(true)
  }

  const save = async () => {
    const hours = Number(weeklyHours)
    if (Number.isNaN(hours) || hours <= 0) {
      toast.error('Enter valid weekly hours')
      return
    }
    const annualDays = Number(annualOpeningDays)
    const sickDays = Number(sickOpeningDays)
    if (Number.isNaN(annualDays) || annualDays < 0 || Number.isNaN(sickDays) || sickDays < 0) {
      toast.error('Enter valid opening leave balances')
      return
    }
    const hoursPerDay = hours / 5
    setSaving(true)
    try {
      await updateEmployment(member.id, {
        employmentType,
        weeklyHours: hours,
        employmentStartDate: startDate || null,
        annualLeaveOpeningHours: annualDays * hoursPerDay,
        sickLeaveOpeningHours: sickDays * hoursPerDay,
      })
      toast.success('Employment details updated')
      setOpen(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button variant="ghost" size="icon" onClick={openDialog} title="Employment & leave settings">
        <CalendarDays className="text-muted-foreground" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Employment — {member.fullName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Employment type</label>
              <Select value={employmentType} onValueChange={(v) => setEmploymentType(v as TeamMember['employmentType'])}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full_time">Full-time</SelectItem>
                  <SelectItem value="part_time">Part-time</SelectItem>
                  <SelectItem value="casual">Casual</SelectItem>
                </SelectContent>
              </Select>
              {employmentType === 'casual' && (
                <p className="mt-1 text-xs text-muted-foreground">Casuals don't accrue paid leave under the NES, so they won't see leave tracking.</p>
              )}
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Ordinary weekly hours</label>
              <Input type="number" min="1" step="0.5" value={weeklyHours} onChange={(e) => setWeeklyHours(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Employment start date</label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1" />
              <p className="mt-1 text-xs text-muted-foreground">Used to calculate accrued leave to date.</p>
            </div>
            {employmentType !== 'casual' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Opening annual leave (days)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    value={annualOpeningDays}
                    onChange={(e) => setAnnualOpeningDays(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Opening sick leave (days)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    value={sickOpeningDays}
                    onChange={(e) => setSickOpeningDays(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <p className="col-span-2 -mt-1 text-xs text-muted-foreground">
                  Leave they already had before this app tracked it — e.g. from a previous system. Added on top of what accrues from their start date.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={save}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default function Settings() {
  const { team, loading, refresh } = useTeamStore()
  const { session } = useAuth()
  const { activeBusinessId } = useActiveBusiness()
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<{ id: string; fullName: string } | null>(null)
  const [removing, setRemoving] = useState(false)

  const removeEmployee = async (id: string) => {
    setRemoving(true)
    const { error } = await deleteUser(id, activeBusinessId ?? undefined)
    setRemoving(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success('Employee removed')
    refresh()
  }

  const submit = async () => {
    if (!fullName.trim() || !email.trim()) return
    setSubmitting(true)
    setError(null)
    const { error, existing } = await createUser({
      email: email.trim(),
      full_name: fullName.trim(),
      role: 'employee',
      redirectTo: `${window.location.origin}/auth/accept-invite`,
      businessId: activeBusinessId ?? undefined,
    })
    setSubmitting(false)
    if (error) {
      setError(error)
      return
    }
    toast.success(
      existing
        ? `${email.trim()} already has a TradeFlow account — they've been added to your team`
        : `Invite sent to ${email.trim()}`
    )
    setFullName('')
    setEmail('')
    setOpen(false)
    refresh()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your business, team and their access.</p>
      </div>

      <BusinessCard />

      <MaterialsMarkupCard />

      <QuoteDefaultsCard />

      <EmailIntegrationCard />

      <PhoneNotificationsCard />

      <SuppliersCard />

      <ImportDataCard />

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle className="flex items-center gap-2">
            <UsersIcon className="size-4 text-muted-foreground" />
            Team
          </CardTitle>
          <Button size="sm" onClick={() => setOpen(true)}>
            <UserPlus />
            Add employee
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            <div className="divide-y divide-border">
              {team.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <Avatar>
                    <AvatarFallback>{m.fullName.slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.fullName}</p>
                    <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                  </div>
                  <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium capitalize text-secondary-foreground">{m.role}</span>
                  {m.role === 'employee' && <TradeRoleSelect member={m} />}
                  {m.role === 'employee' && <RateInput member={m} />}
                  {m.role === 'employee' && <EmploymentDialog member={m} />}
                  {m.role === 'employee' && m.id !== session?.user.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setRemoveTarget({ id: m.id, fullName: m.fullName })}
                    >
                      <Trash2 className="text-muted-foreground" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add an employee</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Name</label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Email</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
              <p className="mt-1 text-xs text-muted-foreground">They'll get an email with a link to set their own password.</p>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={submitting} onClick={submit}>
              {submitting ? 'Sending…' : 'Send invite'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removeTarget}
        onOpenChange={(o) => !o && setRemoveTarget(null)}
        title={`Remove ${removeTarget?.fullName}?`}
        description="They'll immediately lose access to TradeFlow. Any jobs they were assigned to stay as they are."
        confirmLabel={removing ? 'Removing…' : 'Remove'}
        variant="danger"
        onConfirm={() => removeTarget && removeEmployee(removeTarget.id)}
      />
    </div>
  )
}
