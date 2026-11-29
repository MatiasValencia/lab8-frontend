import { useEffect, useState, type FormEvent, type MouseEvent } from 'react'
import { API_BASE_URL, requestApi, requestJson } from './api'
import './lista.css'

type Client = {
  id: number
  name: string
  email: string
  phone: string
}

type ApiClient = {
  id: number
  nombre: string
  correo: string
  telefono: string
}

type ListaClientesProps = {
  path: string
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, destination: string) => void
  navigateTo: (destination: string) => void
}

function ListaClientes({ path, onNavigate, navigateTo }: ListaClientesProps) {
  const [clients, setClients] = useState<Client[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [mutationError, setMutationError] = useState('')
  const isNewClient = path === '/clientes/nuevo'
  const editMatch = path.match(/^\/clientes\/(\d+)\/editar$/)
  const editingClient = editMatch
    ? clients.find((client) => client.id === Number(editMatch[1]))
    : undefined

  useEffect(() => {
    const controller = new AbortController()

    const loadClients = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/clientes/`, {
          signal: controller.signal,
        })
        if (!response.ok) {
          throw new Error(`La API respondió con estado ${response.status}`)
        }

        const apiClients: ApiClient[] = await response.json()
        setClients(
          apiClients.map(({ id, nombre, correo, telefono }) => ({
            id,
            name: nombre,
            email: correo,
            phone: telefono,
          })),
        )
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('No se pudieron cargar los clientes desde la API.', error)
        setLoadError('No se pudieron cargar los clientes. Verifica la conexión con la API e inténtalo de nuevo.')
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    void loadClients()
    return () => controller.abort()
  }, [])

  const saveClient = async (name: string, email: string, phone: string) => {
    setIsSaving(true)
    setMutationError('')
    const payload = { nombre: name, correo: email, telefono: phone }

    try {
      const savedClient = await requestJson<ApiClient>(
        editingClient
          ? `/clientes/${editingClient.id}/`
          : '/clientes/',
        {
          method: editingClient ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        },
      )
      const client = {
        id: savedClient.id,
        name: savedClient.nombre,
        email: savedClient.correo,
        phone: savedClient.telefono,
      }

      setClients((currentClients) =>
        editingClient
          ? currentClients.map((item) => item.id === client.id ? client : item)
          : [...currentClients, client],
      )
      navigateTo('/clientes')
    } catch (error) {
      console.error('No se pudo guardar el cliente en la API.', error)
      setMutationError(
        error instanceof Error
          ? `No se pudo guardar el cliente: ${error.message}`
          : 'No se pudo guardar el cliente. Inténtalo de nuevo.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  const deleteClient = async (client: Client) => {
    const confirmed = window.confirm(
      `¿Seguro que deseas eliminar al cliente ${client.name}?`,
    )
    if (!confirmed) return

    const confirmedAgain = window.confirm(
      'Esta acción no se puede deshacer. ¿Confirmas que quieres eliminarlo?',
    )
    if (!confirmedAgain) return

    setMutationError('')
    setIsSaving(true)
    try {
      await requestApi(`/clientes/${client.id}/`, { method: 'DELETE' })
      setClients((currentClients) =>
        currentClients.filter((item) => item.id !== client.id),
      )
    } catch (error) {
      console.error('No se pudo eliminar el cliente en la API.', error)
      setMutationError(
        error instanceof Error
          ? `No se pudo eliminar el cliente: ${error.message}`
          : 'No se pudo eliminar el cliente. Inténtalo de nuevo.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  if (isNewClient || editingClient) {
    return (
      <ClientForm
        initialClient={editingClient}
        onSave={saveClient}
        isSaving={isSaving}
        mutationError={mutationError}
        onCancel={onNavigate}
        onNavigate={onNavigate}
      />
    )
  }

  return (
    <section className="car-page">
      <div className="car-page-heading">
        <div>
          <p className="eyebrow">Clientes</p>
          <h1>Lista de clientes</h1>
          <p className="car-page-copy">Consulta y administra los clientes registrados.</p>
        </div>
        <a
          className="primary-button"
          href="/clientes/nuevo"
          onClick={(event) => onNavigate(event, '/clientes/nuevo')}
        >
          <span aria-hidden="true">+</span> Agregar cliente
        </a>
      </div>

      {isLoading ? (
        <div className="empty-state" role="status">
          <h2>Cargando clientes…</h2>
        </div>
      ) : loadError ? (
        <div className="empty-state" role="alert">
          <h2>No se pudo cargar la lista</h2>
          <p>{loadError}</p>
        </div>
      ) : clients.length ? (
        <div className="car-list" aria-label="Clientes registrados">
          {clients.map((client) => (
            <article className="car-row" key={client.id}>
              <div className="car-avatar" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4.1 0-7 2.1-7 5v1h14v-1c0-2.9-2.9-5-7-5Z" />
                </svg>
              </div>
              <div className="car-details">
                <h2>{client.name}</h2>
                <p>{client.email} · {client.phone}</p>
              </div>
              <div className="car-actions">
                <a
                  className="secondary-button"
                  href={`/clientes/${client.id}/editar`}
                  onClick={(event) =>
                    onNavigate(event, `/clientes/${client.id}/editar`)
                  }
                >
                  Editar
                </a>
                <button
                  className="danger-button"
                  type="button"
                  disabled={isSaving}
                  onClick={() => void deleteClient(client)}
                >
                  Eliminar
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <span className="empty-car-icon" aria-hidden="true">@</span>
          <h2>Aún no hay clientes</h2>
          <p>Agrega el primero para que aparezca en esta lista.</p>
        </div>
      )}

      {mutationError && <p className="form-error" role="alert">{mutationError}</p>}
      <DataDisclaimer />
      <ApiDisclaimer />
    </section>
  )
}

type ClientFormProps = {
  initialClient?: Client
  onSave: (name: string, email: string, phone: string) => Promise<void>
  isSaving: boolean
  mutationError: string
  onCancel: (event: MouseEvent<HTMLAnchorElement>, destination: string) => void
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, destination: string) => void
}

function ClientForm({
  initialClient,
  onSave,
  isSaving,
  mutationError,
  onCancel,
  onNavigate,
}: ClientFormProps) {
  const [name, setName] = useState(initialClient?.name ?? '')
  const [email, setEmail] = useState(initialClient?.email ?? '')
  const [phone, setPhone] = useState(initialClient?.phone ?? '')
  const [error, setError] = useState('')

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const trimmedPhone = phone.trim()

    if (!trimmedName || !trimmedEmail || !trimmedPhone) {
      setError('Completa todos los campos obligatorios.')
      return
    }
    if (!/^[^\s@]+@[^.\s@]+(?:\.[^.\s@]+)+$/.test(trimmedEmail)) {
      setError('Ingresa un correo válido, por ejemplo usuario@dominio.cl.')
      return
    }
    if (!/^\+569\d{8}$/.test(trimmedPhone)) {
      setError('El teléfono debe comenzar con +569 y continuar con ocho dígitos.')
      return
    }

    setError('')
    void onSave(trimmedName, trimmedEmail, trimmedPhone)
  }

  return (
    <section className="car-page car-form-page">
      <div className="car-page-heading">
        <div>
          <a
            className="back-link"
            href="/clientes"
            onClick={(event) => onNavigate(event, '/clientes')}
          >
            <span aria-hidden="true">←</span> Lista de clientes
          </a>
          <p className="eyebrow form-eyebrow">
            {initialClient ? 'Editar cliente' : 'Nuevo registro'}
          </p>
          <h1>{initialClient ? 'Editar cliente' : 'Agregar cliente'}</h1>
          <p className="car-page-copy">Ingresa los datos del cliente.</p>
        </div>
      </div>

      <form className="car-form" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Nombre del cliente <span className="required-mark" aria-hidden="true">*</span></span>
          <input
            type="text"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Camila Pérez"
            autoComplete="name"
            required
          />
        </label>

        <label className="form-field">
          <span>Correo del cliente <span className="required-mark" aria-hidden="true">*</span></span>
          <input
            type="text"
            name="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="usuario@dominio.cl"
            autoComplete="email"
            inputMode="email"
            required
          />
        </label>

        <label className="form-field">
          <span>Teléfono del cliente <span className="required-mark" aria-hidden="true">*</span></span>
          <input
            type="text"
            name="phone"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+56912345678"
            autoComplete="tel"
            inputMode="tel"
            required
          />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}
        {mutationError && <p className="form-error" role="alert">{mutationError}</p>}

        <div className="form-actions">
          <a
            className="secondary-button"
            href="/clientes"
            onClick={(event) => onCancel(event, '/clientes')}
          >
            Descartar cambios
          </a>
          <button className="primary-button" type="submit" disabled={isSaving}>
            {isSaving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>

      <DataDisclaimer />
      <ApiDisclaimer />
    </section>
  )
}

function DataDisclaimer() {
  return (
    <aside className="disclaimer api-disclaimer" aria-label="Aviso sobre datos de prueba">
      <span className="disclaimer-icon" aria-hidden="true">i</span>
      <p>
        <strong>Datos ficticios:</strong> utiliza únicamente datos de clientes
        ficticios en esta demostración.
      </p>
    </aside>
  )
}

function ApiDisclaimer() {
  return (
    <aside className="disclaimer api-disclaimer" aria-label="Aviso sobre la API">
      <span className="disclaimer-icon" aria-hidden="true">i</span>
      <p>
        <strong>API conectada:</strong> las listas y operaciones de crear,
        editar y eliminar se guardan en el backend.
      </p>
    </aside>
  )
}

export default ListaClientes
