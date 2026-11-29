import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { useState, type MouseEvent } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ListaClientes from './ListaClientes'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderListaClientes(
  initialPath = '/clientes',
  apiClients: { id: number; nombre: string; correo: string; telefono: string }[] = [],
) {
  const clients = [...apiClients]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input)
      const method = init.method ?? 'GET'

      if (method === 'GET') {
        return { ok: true, status: 200, json: async () => clients }
      }
      if (method === 'DELETE') {
        const id = Number(path.split('/').filter(Boolean).at(-1))
        const index = clients.findIndex((client) => client.id === id)
        if (index >= 0) clients.splice(index, 1)
        return { ok: true, status: 204, text: async () => '' }
      }

      const payload = JSON.parse(String(init.body)) as Omit<
        (typeof clients)[number],
        'id'
      >
      const id = Number(path.split('/').filter(Boolean).at(-1))
      const client = { id: method === 'POST' ? 100 : id, ...payload }
      if (method === 'POST') clients.push(client)
      else {
        const index = clients.findIndex((item) => item.id === id)
        if (index >= 0) clients[index] = client
      }
      return { ok: true, status: 200, json: async () => client }
    }),
  )

  function Harness() {
    const [path, setPath] = useState(initialPath)
    const navigateTo = (destination: string) => setPath(destination)
    const onNavigate = (
      event: MouseEvent<HTMLAnchorElement>,
      destination: string,
    ) => {
      event.preventDefault()
      navigateTo(destination)
    }

    return (
      <ListaClientes
        path={path}
        onNavigate={onNavigate}
        navigateTo={navigateTo}
      />
    )
  }

  return render(<Harness />)
}

describe('ListaClientes', () => {
  it('consulta la lista vacía y agrega y consulta un cliente válido', async () => {
    const user = userEvent.setup()
    renderListaClientes()

    expect(await screen.findByText('Aún no hay clientes')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /agregar cliente/i }))
    await user.type(screen.getByLabelText(/nombre del cliente/i), ' Camila Pérez ')
    await user.type(
      screen.getByLabelText(/correo del cliente/i),
      ' camila@example.cl ',
    )
    await user.type(
      screen.getByLabelText(/teléfono del cliente/i),
      ' +56912345678 ',
    )
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(screen.getByRole('heading', { name: 'Camila Pérez' })).toBeInTheDocument()
    expect(screen.getByText('camila@example.cl · +56912345678'))
      .toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/clientes\/$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          nombre: 'Camila Pérez',
          correo: 'camila@example.cl',
          telefono: '+56912345678',
        }),
      }),
    )
  })

  it('carga clientes desde la API y adapta sus campos', async () => {
    renderListaClientes('/clientes', [
      {
        id: 1,
        nombre: 'Ana Perez',
        correo: 'ana.perez@example.com',
        telefono: '+56911111111',
      },
    ])

    expect(await screen.findByRole('heading', { name: 'Ana Perez' }))
      .toBeInTheDocument()
    expect(screen.getByText('ana.perez@example.com · +56911111111'))
      .toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/clientes\/$/),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('rechaza el formulario vacío y uno parcialmente completo', async () => {
    const user = userEvent.setup()
    renderListaClientes('/clientes/nuevo')
    const form = screen.getByRole('button', { name: 'Guardar cambios' })
      .closest('form')

    expect(form).not.toBeNull()
    fireEvent.submit(form!)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Completa todos los campos obligatorios.',
    )

    await user.type(screen.getByLabelText(/nombre del cliente/i), 'Camila')
    fireEvent.submit(form!)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agregar cliente' }))
      .toBeInTheDocument()
  })

  it.each([
    ['correo sin arroba', 'usuario.dominio.cl', '+56912345678'],
    ['correo sin sufijo de dominio', 'usuario@dominio', '+56912345678'],
    ['teléfono con prefijo incorrecto', 'usuario@dominio.cl', '+56812345678'],
    ['teléfono con longitud incorrecta', 'usuario@dominio.cl', '+5691234567'],
  ])('rechaza datos inválidos: %s', async (_caseName, email, phone) => {
    const user = userEvent.setup()
    renderListaClientes('/clientes/nuevo')
    await user.type(screen.getByLabelText(/nombre del cliente/i), 'Camila')
    await user.type(screen.getByLabelText(/correo del cliente/i), email)
    await user.type(screen.getByLabelText(/teléfono del cliente/i), phone)
    fireEvent.submit(
      screen.getByRole('button', { name: 'Guardar cambios' }).closest('form')!,
    )

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agregar cliente' }))
      .toBeInTheDocument()
  })

  it('edita un cliente existente sin duplicarlo', async () => {
    const user = userEvent.setup()
    renderListaClientes()

    await user.click(screen.getByRole('link', { name: /agregar cliente/i }))
    await user.type(screen.getByLabelText(/nombre del cliente/i), 'Camila')
    await user.type(screen.getByLabelText(/correo del cliente/i), 'c@example.cl')
    await user.type(screen.getByLabelText(/teléfono del cliente/i), '+56912345678')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    await user.click(screen.getByRole('link', { name: 'Editar' }))
    expect(screen.getByLabelText(/nombre del cliente/i)).toHaveValue('Camila')
    await user.clear(screen.getByLabelText(/nombre del cliente/i))
    await user.type(screen.getByLabelText(/nombre del cliente/i), 'Camila Pérez')
    await user.clear(screen.getByLabelText(/correo del cliente/i))
    await user.type(
      screen.getByLabelText(/correo del cliente/i),
      'camila@example.cl',
    )
    await user.clear(screen.getByLabelText(/teléfono del cliente/i))
    await user.type(
      screen.getByLabelText(/teléfono del cliente/i),
      '+56987654321',
    )
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Camila Pérez' })).toBeInTheDocument()
    expect(screen.queryByText('c@example.cl · +56912345678'))
      .not.toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/clientes\/100\/$/),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          nombre: 'Camila Pérez',
          correo: 'camila@example.cl',
          telefono: '+56987654321',
        }),
      }),
    )
  })

  it('elimina el cliente solo tras las dos confirmaciones', async () => {
    const user = userEvent.setup()
    renderListaClientes()

    await user.click(screen.getByRole('link', { name: /agregar cliente/i }))
    await user.type(screen.getByLabelText(/nombre del cliente/i), 'Camila')
    await user.type(screen.getByLabelText(/correo del cliente/i), 'c@example.cl')
    await user.type(screen.getByLabelText(/teléfono del cliente/i), '+56912345678')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const confirm = vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(screen.getByRole('heading', { name: 'Camila' })).toBeInTheDocument()
    expect(confirm).toHaveBeenCalledTimes(2)

    confirm.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(screen.getByText('Aún no hay clientes')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/clientes\/100\/$/),
      expect.objectContaining({ method: 'DELETE' }),
    )
  })
})
