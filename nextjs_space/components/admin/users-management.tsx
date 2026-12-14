'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Topbar } from '@/components/layout/topbar'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RoleBadge } from '@/components/admin/role-badge'
import { FadeIn } from '@/components/ui/animate'
import { Search, Pencil, Users, Loader2, RefreshCw, Keyboard, AlertCircle, Settings2, UserPlus } from 'lucide-react'
import { ORG_LEVELS, ORG_LEVEL_LABEL } from '@/lib/org-chart'
import { toast } from 'sonner'

type Field = {
  id: number
  columnName: string
  label: string
  fieldType: string
  sqlExpression: string | null
  isVisible: boolean
  isEditable: boolean
  sortOrder: number
}

type LocalUser = {
  id: number
  name: string
  username: string | null
  email: string
  isActive: boolean
  role: { id: number; name: string; label: string }
  sector: { id: number; name: string } | null
  coordination: { id: number; name: string } | null
}

type RoleOption = { id: number; name: string; label: string }
type SectorOption = { id: number; name: string }
type CoordOption = { id: number; name: string; sectorId: number }
type DataSourceOption = { id: number; name: string }

const FIELD_TYPES = ['text', 'number', 'date', 'datetime', 'boolean', 'badge', 'currency']
const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'

function formatValue(value: unknown, type: string): string {
  if (value === null || value === undefined || value === '') return '—'
  if (type === 'boolean') return value ? 'Sim' : 'Não'
  if (type === 'currency') {
    const n = Number(value)
    if (Number.isFinite(n)) return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  }
  if (type === 'number') {
    const n = Number(value)
    if (Number.isFinite(n)) return n.toLocaleString('pt-BR')
  }
  if (type === 'date' || type === 'datetime') {
    const d = new Date(String(value))
    if (!Number.isNaN(d.getTime())) {
      return type === 'date' ? d.toLocaleDateString('pt-BR') : d.toLocaleString('pt-BR')
    }
  }
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function pick(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = row[key]
    if (value !== null && value !== undefined && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function identityOf(row: Record<string, unknown>) {
  return {
    username: pick(row, ['username', 'usuario', 'user_name', 'login', 'user_login']),
    email: pick(row, ['email', 'e_mail', 'mail']),
    name: pick(row, ['name', 'nome', 'full_name', 'nome_completo', 'display_name']),
  }
}

export function UsersManagement() {
  const [fields, setFields] = useState<Field[]>([])
  const [rows, setRows] = useState<Record<string, unknown>[]>([])
  const [columns, setColumns] = useState<string[]>([])
  const [dataSources, setDataSources] = useState<DataSourceOption[]>([])
  const [dsId, setDsId] = useState('')
  const [sql, setSql] = useState('')
  const [roles, setRoles] = useState<RoleOption[]>([])
  const [sectors, setSectors] = useState<SectorOption[]>([])
  const [coords, setCoords] = useState<CoordOption[]>([])
  const [localUsers, setLocalUsers] = useState<LocalUser[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [configOpen, setConfigOpen] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [selectedField, setSelectedField] = useState<Field | null>(null)
  const [fieldOpen, setFieldOpen] = useState(false)
  const [savingField, setSavingField] = useState(false)
  const [hint, setHint] = useState('')
  const [fieldForm, setFieldForm] = useState({
    label: '', columnName: '', fieldType: 'text', sqlExpression: '', isVisible: true, isEditable: false, sortOrder: '0',
  })
  const [permOpen, setPermOpen] = useState(false)
  const [permRow, setPermRow] = useState<Record<string, unknown> | null>(null)
  const [savingPerm, setSavingPerm] = useState(false)
  const [permForm, setPermForm] = useState({ roleId: '3', sectorId: 'none', coordinationId: 'none', isActive: true })
  const [createOpen, setCreateOpen] = useState(false)
  const [savingCreate, setSavingCreate] = useState(false)
  const emptyCreate = {
    name: '', username: '', email: '', password: '', jobTitle: '',
    roleId: '3', sectorId: 'none', coordinationId: 'none', orgLevel: 'COLABORADOR', isActive: true,
  }
  const [createForm, setCreateForm] = useState({ ...emptyCreate })

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/users-directory')
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || 'Falha ao carregar a origem de usuários.')
        return
      }
      setDsId(data.screen?.dataSourceId ? String(data.screen.dataSourceId) : '')
      setSql(data.screen?.baseSql ?? '')
      setDataSources(Array.isArray(data.dataSources) ? data.dataSources : [])
      setRoles(Array.isArray(data.roles) ? data.roles : [])
      setFields(Array.isArray(data.fields) ? data.fields : [])
    } catch {
      setError('Não foi possível conectar ao servidor.')
    }
  }, [])

  const loadRows = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/users-directory/rows')
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || 'Falha ao consultar o banco.')
        setRows([])
        return
      }
      setRows(Array.isArray(data.rows) ? data.rows : [])
      setColumns(Array.isArray(data.columns) ? data.columns : [])
      setFields(Array.isArray(data.fields) ? data.fields : [])
    } catch {
      setError('Não foi possível conectar ao servidor.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadLocal = useCallback(async () => {
    try {
      const res = await fetch('/api/users')
      const data = await res.json()
      setLocalUsers(Array.isArray(data) ? data : [])
    } catch {
      setLocalUsers([])
    }
  }, [])

  useEffect(() => {
    loadConfig()
    loadRows()
    loadLocal()
    fetch('/api/sectors').then((r) => r.json()).then((d) => {
      setSectors((d ?? []).map((s: any) => ({ id: s.id, name: s.name })))
    }).catch(() => {})
    fetch('/api/coordinations').then((r) => r.json()).then((d) => {
      setCoords((d ?? []).map((c: any) => ({ id: c.id, name: c.name, sectorId: c.sectorId })))
    }).catch(() => {})
  }, [loadConfig, loadRows, loadLocal])

  const localIndex = useMemo(() => {
    const byUsername = new Map<string, LocalUser>()
    const byEmail = new Map<string, LocalUser>()
    for (const u of localUsers) {
      if (u.username) byUsername.set(u.username.toLowerCase(), u)
      if (u.email) byEmail.set(u.email.toLowerCase(), u)
    }
    return { byUsername, byEmail }
  }, [localUsers])

  function findLocal(row: Record<string, unknown>): LocalUser | null {
    const { username, email } = identityOf(row)
    if (username) {
      const found = localIndex.byUsername.get(username.toLowerCase())
      if (found) return found
    }
    if (email) {
      const found = localIndex.byEmail.get(email.toLowerCase())
      if (found) return found
    }
    return null
  }

  const visibleFields = useMemo(() => fields.filter((f) => f.isVisible && (columns.includes(f.columnName) || f.sqlExpression)), [fields, columns])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) =>
      visibleFields.some((f) => String(row[f.columnName] ?? '').toLowerCase().includes(term)),
    )
  }, [rows, search, visibleFields])

  const openFieldEditor = useCallback((field: Field | null) => {
    if (!field) {
      setHint('Selecione uma coluna para editar ou pressione F2 para abrir o mapeamento completo.')
      return
    }
    setSelectedField(field)
    setFieldForm({
      label: field.label,
      columnName: field.columnName,
      fieldType: field.fieldType,
      sqlExpression: field.sqlExpression ?? '',
      isVisible: field.isVisible,
      isEditable: field.isEditable,
      sortOrder: String(field.sortOrder),
    })
    setHint('')
    setFieldOpen(true)
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isF2 = e.key === 'F2'
      const isCtrlF4 = e.ctrlKey && e.key === 'F4'
      if (!isF2 && !isCtrlF4) return
      e.preventDefault()
      if (!fieldOpen && !permOpen && !createOpen) setConfigOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fieldOpen, permOpen, createOpen])

  async function saveField() {
    setSavingField(true)
    try {
      const res = await fetch(selectedField ? `/api/admin/fields/${selectedField.id}` : '/api/admin/users-directory/fields', {
        method: selectedField ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...fieldForm,
          columnName: fieldForm.columnName.trim(),
          sqlExpression: fieldForm.sqlExpression.trim() || null,
          sortOrder: Number(fieldForm.sortOrder) || 0,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data?.error || 'Não foi possível salvar o campo.')
        return
      }
      setFieldOpen(false)
      toast.success('Campo atualizado')
      await loadRows()
    } catch (e) {
      console.error(e)
      toast.error('Não foi possível salvar o campo.')
    } finally {
      setSavingField(false)
    }
  }

  function newField() {
    setSelectedField(null)
    setFieldForm({ label: '', columnName: '', fieldType: 'text', sqlExpression: '', isVisible: true, isEditable: false, sortOrder: String(Math.max(0, ...fields.map((f) => f.sortOrder)) + 1) })
    setFieldOpen(true)
  }

  async function moveField(index: number, direction: number) {
    const ordered = [...fields]
    const target = index + direction
    if (target < 0 || target >= ordered.length) return
    ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
    try {
      const res = await fetch('/api/admin/users-directory/fields', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: ordered.map((f) => f.id) }),
      })
      if (!res.ok) throw new Error('Falha ao ordenar campos')
      await loadRows()
    } catch (e) { console.error(e); toast.error('Não foi possível ordenar os campos.') }
  }

  async function saveConfig() {
    setSavingConfig(true)
    setWarning('')
    try {
      const res = await fetch('/api/admin/users-directory', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataSourceId: Number(dsId), baseSql: sql }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data?.error || 'Não foi possível salvar a origem.')
        return
      }
      if (data.warning) setWarning(String(data.warning))
      else toast.success('Origem atualizada')
      if (Array.isArray(data.fields)) setFields(data.fields)
      await loadRows()
    } catch (e) {
      console.error(e)
      toast.error('Não foi possível salvar a consulta.')
    } finally {
      setSavingConfig(false)
    }
  }

  function openPermissions(row: Record<string, unknown>) {
    const local = findLocal(row)
    const identity = identityOf(row)
    setPermRow(row)
    setPermForm({
      roleId: local ? String(local.role?.id ?? 3) : '3',
      sectorId: local?.sector ? String(local.sector.id) : 'none',
      coordinationId: local?.coordination ? String(local.coordination.id) : 'none',
      isActive: local ? local.isActive : true,
    })
    if (!identity.username && !identity.email) {
      toast.error('Esta linha não tem usuário nem e-mail. Mapeie a coluna com F2.')
    }
    setPermOpen(true)
  }

  async function savePermissions() {
    if (!permRow) return
    const identity = identityOf(permRow)
    setSavingPerm(true)
    try {
      const res = await fetch('/api/admin/users-directory/permissions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: identity.username || null,
          email: identity.email || null,
          name: identity.name || null,
          roleId: Number(permForm.roleId),
          sectorId: permForm.sectorId,
          coordinationId: permForm.coordinationId,
          isActive: permForm.isActive,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data?.error || 'Não foi possível salvar as permissões.')
        return
      }
      toast.success('Permissões atualizadas')
      setPermOpen(false)
      await loadLocal()
    } finally {
      setSavingPerm(false)
    }
  }

  const filteredCoords = permForm.sectorId !== 'none'
    ? coords.filter((c) => c.sectorId === Number(permForm.sectorId))
    : coords

  const createCoords = createForm.sectorId !== 'none'
    ? coords.filter((c) => c.sectorId === Number(createForm.sectorId))
    : coords

  function openCreate() {
    setCreateForm({ ...emptyCreate, roleId: roles[0] ? String(roles[0].id) : '3' })
    setCreateOpen(true)
  }

  async function saveCreate() {
    if (!createForm.name.trim() || !createForm.email.trim() || !createForm.password) {
      toast.error('Informe nome, e-mail e senha.')
      return
    }
    setSavingCreate(true)
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...createForm,
          name: createForm.name.trim(),
          username: createForm.username.trim().toLowerCase(),
          email: createForm.email.trim().toLowerCase(),
          jobTitle: createForm.jobTitle.trim(),
          roleId: Number(createForm.roleId),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data?.error || 'Não foi possível criar o usuário.')
        return
      }
      toast.success(`Usuário ${data?.username || data?.name || ''} criado`)
      setCreateOpen(false)
      setCreateForm({ ...emptyCreate })
      await Promise.all([loadRows(), loadLocal()])
    } catch (e) {
      console.error(e)
      toast.error('Não foi possível criar o usuário.')
    } finally {
      setSavingCreate(false)
    }
  }

  const permIdentity = permRow ? identityOf(permRow) : { username: '', email: '', name: '' }

  return (
    <div>
      <Topbar />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <FadeIn>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2">
                <Users className="h-6 w-6 text-primary" /> Gestão de Usuários
              </h1>
              <p className="text-muted-foreground text-sm">
                {loading ? 'Consultando o banco…' : `${filtered.length} usuário(s) na origem de dados`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={openCreate}>
                <UserPlus className="mr-1.5 h-4 w-4" /> Adicionar usuário
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfigOpen((v) => !v)}>
                <Settings2 className="mr-1.5 h-4 w-4" /> Mapear campos (F2)
              </Button>
              <Button variant="outline" size="sm" onClick={() => { loadRows(); loadLocal() }} disabled={loading}>
                {loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
                Atualizar
              </Button>
            </div>
          </div>
        </FadeIn>

        <Dialog open={configOpen} onOpenChange={setConfigOpen}>
          <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Mapeamento de Usuários</DialogTitle>
              <DialogDescription>Configure a consulta e os campos desta aba diretamente no banco, sem criar telas.</DialogDescription>
            </DialogHeader>
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-[240px_1fr]">
                  <div className="space-y-1.5">
                    <Label>Fonte de dados</Label>
                    <Select value={dsId || 'none'} onValueChange={setDsId}>
                      <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent>
                        {dataSources.length === 0 && <SelectItem value="none">Nenhuma conexão ativa</SelectItem>}
                        {dataSources.map((ds) => (
                          <SelectItem key={ds.id} value={String(ds.id)}>{ds.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="users-list-sql">SQL da listagem</Label>
                    <Textarea
                      id="users-list-sql"
                      rows={3}
                      className="font-mono text-xs"
                      value={sql}
                      onChange={(e) => setSql(e.target.value)}
                      placeholder="SELECT id, nome, usuario, email, setor FROM usuarios"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Somente leitura (SELECT/WITH). Retorne a coluna id para usar :id no SQL de cada campo. Salvar consulta importa as colunas retornadas.
                </p>
                <div className="flex justify-end gap-2">
                  <Button size="sm" onClick={saveConfig} disabled={savingConfig || !dsId}>
                    {savingConfig ? 'Consultando…' : 'Salvar consulta e carregar campos'}
                  </Button>
                </div>
                <h3 className="text-sm font-semibold">Campos</h3>
                <Table>
                  <TableHeader><TableRow><TableHead>Rótulo</TableHead><TableHead>Chave</TableHead><TableHead>Tipo</TableHead><TableHead>SQL do campo</TableHead><TableHead>Ações</TableHead></TableRow></TableHeader>
                  <TableBody>{fields.map((f, index) => (
                    <TableRow key={f.id}>
                      <TableCell>{f.label}{!f.isVisible && <span className="block text-xs text-muted-foreground">Oculto na lista</span>}</TableCell>
                      <TableCell className="font-mono text-xs">{f.columnName}</TableCell>
                      <TableCell>{f.fieldType}</TableCell>
                      <TableCell className="max-w-xs whitespace-normal break-words font-mono text-xs">{f.sqlExpression || 'Direto da coluna na listagem'}</TableCell>
                      <TableCell><div className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => openFieldEditor(f)}>Editar</Button>
                        <Button size="sm" variant="outline" aria-label={`Subir ${f.label}`} disabled={index === 0} onClick={() => moveField(index, -1)}>↑</Button>
                        <Button size="sm" variant="outline" aria-label={`Descer ${f.label}`} disabled={index === fields.length - 1} onClick={() => moveField(index, 1)}>↓</Button>
                      </div></TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
                <Button variant="outline" size="sm" onClick={newField}>Novo campo</Button>
              </div>
            <DialogFooter><Button variant="outline" onClick={() => setConfigOpen(false)}>Fechar</Button></DialogFooter>
          </DialogContent>
        </Dialog>

        {hint && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">{hint}</p>
        )}

        {warning && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="break-all">{warning}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="break-all">{error}</span>
          </div>
        )}

        <FadeIn>
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar na origem de dados…"
                    value={search}
                    onChange={(e: any) => setSearch(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-muted-foreground">
                  <Keyboard className="h-3.5 w-3.5" /> F2 abre o mapeamento de Usuários
                </span>
                <Button variant="outline" size="sm" onClick={() => openFieldEditor(selectedField)} disabled={!selectedField}>
                  <Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar campo
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center gap-2 p-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Consultando o banco…
                </div>
              ) : filtered.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">Nenhum usuário encontrado.</div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {visibleFields.map((f) => (
                          <TableHead
                            key={f.id}
                            onClick={() => { setSelectedField(f); setHint('') }}
                            className={`cursor-pointer whitespace-nowrap select-none ${selectedField?.id === f.id ? 'bg-primary/10 text-foreground' : ''}`}
                            title="Clique para selecionar e use Editar campo; F2 abre o mapeamento completo"
                          >
                            {f.label}
                          </TableHead>
                        ))}
                        <TableHead className="whitespace-nowrap">Perfil</TableHead>
                        <TableHead className="whitespace-nowrap">Setor</TableHead>
                        <TableHead className="whitespace-nowrap">Status</TableHead>
                        <TableHead className="w-10"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((row, i) => {
                        const local = findLocal(row)
                        return (
                          <TableRow key={i}>
                            {visibleFields.map((f) => (
                              <TableCell key={f.id} className="whitespace-nowrap text-sm">
                                {f.fieldType === 'badge' ? (
                                  <Badge variant="secondary">{formatValue(row[f.columnName], 'text')}</Badge>
                                ) : (
                                  formatValue(row[f.columnName], f.fieldType)
                                )}
                              </TableCell>
                            ))}
                            <TableCell>
                              {local ? <RoleBadge role={local.role?.name ?? 'LEITOR'} label={local.role?.label} /> : <span className="text-xs text-muted-foreground">—</span>}
                            </TableCell>
                            <TableCell className="text-sm">{local?.sector?.name ?? '—'}</TableCell>
                            <TableCell>
                              {local ? (
                                <Badge variant={local.isActive ? 'default' : 'secondary'} className="text-[10px]">
                                  {local.isActive ? 'Ativo' : 'Inativo'}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-[10px]">Sem permissão</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <Button variant="ghost" size="icon" onClick={() => openPermissions(row)} title="Permissões e setor">
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </FadeIn>

        <p className="text-xs text-muted-foreground">
          {filtered.length} registro(s) · {visibleFields.length} coluna(s) visível(is). Perfil, setor e status são gravados na base do DocFlows.
        </p>

        <Dialog open={fieldOpen} onOpenChange={setFieldOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Pencil className="h-4 w-4" /> {selectedField ? 'Editar campo' : 'Novo campo'}</DialogTitle>
              <DialogDescription>
                {selectedField ? `Campo ${selectedField.columnName} da origem de usuários.` : 'Informe a chave da coluna ou um SELECT que retorne um único valor por usuário.'}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="uf-label">Rótulo</Label>
                  <Input id="uf-label" value={fieldForm.label} onChange={(e) => setFieldForm({ ...fieldForm, label: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="uf-col">Chave (coluna)</Label>
                  <Input id="uf-col" className="font-mono text-xs" value={fieldForm.columnName} onChange={(e) => setFieldForm({ ...fieldForm, columnName: e.target.value })} placeholder="nome_coluna" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="uf-sql">SQL do campo</Label>
                <Textarea
                  id="uf-sql"
                  rows={3}
                  className="font-mono text-xs"
                  value={fieldForm.sqlExpression}
                  onChange={(e) => setFieldForm({ ...fieldForm, sqlExpression: e.target.value })}
                  placeholder="SELECT nome FROM usuarios WHERE id = :id"
                />
                <p className="text-xs text-muted-foreground">Opcional. Use <code className="rounded bg-muted px-1">:id</code> como parâmetro do registro.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="uf-type">Tipo</Label>
                  <select id="uf-type" className={selectClass} value={fieldForm.fieldType} onChange={(e) => setFieldForm({ ...fieldForm, fieldType: e.target.value })}>
                    {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="uf-order">Ordem</Label>
                  <Input id="uf-order" value={fieldForm.sortOrder} onChange={(e) => setFieldForm({ ...fieldForm, sortOrder: e.target.value })} />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-md border px-3 py-2">
                <span className="text-sm">Visível</span>
                <Switch checked={fieldForm.isVisible} onCheckedChange={(v) => setFieldForm({ ...fieldForm, isVisible: v })} />
              </div>
              <div className="flex items-center justify-between rounded-md border px-3 py-2">
                <span className="text-sm">Editável</span>
                <Switch checked={fieldForm.isEditable} onCheckedChange={(v) => setFieldForm({ ...fieldForm, isEditable: v })} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setFieldOpen(false)}>Cancelar</Button>
              <Button onClick={saveField} disabled={savingField}>{savingField ? 'Salvando…' : 'Salvar'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={permOpen} onOpenChange={setPermOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Permissões do usuário</DialogTitle>
              <DialogDescription>
                {permIdentity.name || permIdentity.username || permIdentity.email || 'Registro da origem de dados'}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Usuário</Label>
                  <Input value={permIdentity.username || '—'} readOnly className="bg-muted/40" />
                </div>
                <div className="space-y-1.5">
                  <Label>E-mail</Label>
                  <Input value={permIdentity.email || '—'} readOnly className="bg-muted/40" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Perfil</Label>
                  <Select value={permForm.roleId} onValueChange={(v: string) => setPermForm({ ...permForm, roleId: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Setor</Label>
                  <Select value={permForm.sectorId} onValueChange={(v: string) => setPermForm({ ...permForm, sectorId: v, coordinationId: 'none' })}>
                    <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nenhum</SelectItem>
                      {sectors.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Coordenação</Label>
                <Select value={permForm.coordinationId} onValueChange={(v: string) => setPermForm({ ...permForm, coordinationId: v })}>
                  <SelectTrigger><SelectValue placeholder="Nenhuma" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhuma</SelectItem>
                    {filteredCoords.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-3">
                <Switch checked={permForm.isActive} onCheckedChange={(v: boolean) => setPermForm({ ...permForm, isActive: v })} />
                <Label>{permForm.isActive ? 'Ativo' : 'Inativo'}</Label>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPermOpen(false)}>Cancelar</Button>
              <Button onClick={savePermissions} disabled={savingPerm}>{savingPerm ? 'Salvando…' : 'Salvar'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><UserPlus className="h-4 w-4" /> Adicionar usuário</DialogTitle>
              <DialogDescription>
                Cadastro manual na base do DocFlows. O usuário passa a aparecer também na listagem vinda do banco.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nu-name">Nome *</Label>
                  <Input id="nu-name" value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} placeholder="Nome completo" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nu-username">Usuário</Label>
                  <Input id="nu-username" className="font-mono text-sm" value={createForm.username} onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })} placeholder="joao.silva" />
                  <p className="text-xs text-muted-foreground">Login pelo usuário. 3 a 60 caracteres.</p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="nu-email">E-mail *</Label>
                  <Input id="nu-email" type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} placeholder="joao@empresa.com" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nu-password">Senha *</Label>
                  <Input id="nu-password" type="password" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} placeholder="Mínimo 6 caracteres" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Perfil *</Label>
                  <Select value={createForm.roleId} onValueChange={(v: string) => setCreateForm({ ...createForm, roleId: v })}>
                    <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nu-job">Cargo</Label>
                  <Input id="nu-job" value={createForm.jobTitle} onChange={(e) => setCreateForm({ ...createForm, jobTitle: e.target.value })} placeholder="Analista de Logística" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Setor</Label>
                  <Select value={createForm.sectorId} onValueChange={(v: string) => setCreateForm({ ...createForm, sectorId: v, coordinationId: 'none' })}>
                    <SelectTrigger><SelectValue placeholder="Nenhum" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nenhum</SelectItem>
                      {sectors.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Coordenação</Label>
                  <Select value={createForm.coordinationId} onValueChange={(v: string) => setCreateForm({ ...createForm, coordinationId: v })}>
                    <SelectTrigger><SelectValue placeholder="Nenhuma" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nenhuma</SelectItem>
                      {createCoords.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Nível no organograma</Label>
                <Select value={createForm.orgLevel} onValueChange={(v: string) => setCreateForm({ ...createForm, orgLevel: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {ORG_LEVELS.map((level) => <SelectItem key={level} value={level}>{ORG_LEVEL_LABEL[level]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-3 rounded-md border px-3 py-2">
                <Switch checked={createForm.isActive} onCheckedChange={(v: boolean) => setCreateForm({ ...createForm, isActive: v })} />
                <Label>{createForm.isActive ? 'Ativo' : 'Inativo'}</Label>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button onClick={saveCreate} disabled={savingCreate}>{savingCreate ? 'Criando…' : 'Criar usuário'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
