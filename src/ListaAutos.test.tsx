import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { useState, type MouseEvent } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ListaAutos from './ListaAutos'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderListaAutos(
  initialPath = '/automoviles',
  apiCars: { id: number; marca: string; modelo: string; anio: number }[] = [],
) {
  const cars = [...apiCars]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const path = String(input)
      const method = init.method ?? 'GET'

      if (method === 'GET') {
        return { ok: true, status: 200, json: async () => cars }
      }
      if (method === 'DELETE') {
        const id = Number(path.split('/').filter(Boolean).at(-1))
        const index = cars.findIndex((car) => car.id === id)
        if (index >= 0) cars.splice(index, 1)
        return { ok: true, status: 204, text: async () => '' }
      }

      const payload = JSON.parse(String(init.body)) as Omit<
        (typeof cars)[number],
        'id'
      >
      const id = Number(path.split('/').filter(Boolean).at(-1))
      const car = { id: method === 'POST' ? 100 : id, ...payload }
      if (method === 'POST') cars.push(car)
      else {
        const index = cars.findIndex((item) => item.id === id)
        if (index >= 0) cars[index] = car
      }
      return { ok: true, status: 200, json: async () => car }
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
      <ListaAutos
        path={path}
        onNavigate={onNavigate}
        navigateTo={navigateTo}
      />
    )
  }

  return render(<Harness />)
}

describe('ListaAutos', () => {
  it('consulta la lista vacía y agrega y consulta un automóvil válido', async () => {
    const user = userEvent.setup()
    renderListaAutos()

    expect(await screen.findByText('Aún no hay automóviles')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: /agregar automóvil/i }))
    await user.type(screen.getByLabelText(/marca del auto/i), ' Toyota ')
    await user.type(screen.getByLabelText(/modelo del auto/i), ' Corolla ')
    await user.clear(screen.getByLabelText(/año del auto/i))
    await user.type(screen.getByLabelText(/año del auto/i), '2024')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(screen.getByRole('heading', { name: 'Toyota Corolla' }))
      .toBeInTheDocument()
    expect(screen.getByText('Año 2024')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/automoviles\/$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ marca: 'Toyota', modelo: 'Corolla', anio: 2024 }),
      }),
    )
  })

  it('carga automóviles desde la API y adapta sus campos', async () => {
    renderListaAutos('/automoviles', [
      { id: 2, marca: 'Toyota', modelo: 'Hilux', anio: 2024 },
    ])

    expect(await screen.findByRole('heading', { name: 'Toyota Hilux' }))
      .toBeInTheDocument()
    expect(screen.getByText('Año 2024')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/automoviles\/$/),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('mantiene el formulario visible cuando la API rechaza la creación', async () => {
    const user = userEvent.setup()
    renderListaAutos()
    expect(await screen.findByText('Aún no hay automóviles')).toBeInTheDocument()

    vi.mocked(fetch).mockImplementationOnce(async () => ({
      ok: false,
      status: 400,
      text: async () => '{"marca":["Este campo es obligatorio."]}',
    } as Response))

    await user.click(screen.getByRole('link', { name: /agregar automóvil/i }))
    await user.type(screen.getByLabelText(/marca del auto/i), 'Toyota')
    await user.type(screen.getByLabelText(/modelo del auto/i), 'Corolla')
    await user.clear(screen.getByLabelText(/año del auto/i))
    await user.type(screen.getByLabelText(/año del auto/i), '2024')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo guardar el automóvil',
    )
    expect(screen.getByLabelText(/marca del auto/i)).toHaveValue('Toyota')
  })

  it('rechaza el formulario vacío y uno parcialmente completo', async () => {
    const user = userEvent.setup()
    renderListaAutos('/automoviles/nuevo')
    const form = screen.getByRole('button', { name: 'Guardar cambios' })
      .closest('form')

    expect(form).not.toBeNull()
    fireEvent.submit(form!)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Completa todos los campos con valores válidos.',
    )

    await user.type(screen.getByLabelText(/marca del auto/i), 'Honda')
    fireEvent.submit(form!)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agregar automóvil' }))
      .toBeInTheDocument()
  })

  it('rechaza un año decimal y acepta el límite entero inferior ingresado', async () => {
    const user = userEvent.setup()
    renderListaAutos('/automoviles/nuevo')
    await user.type(screen.getByLabelText(/marca del auto/i), 'Ford')
    await user.type(screen.getByLabelText(/modelo del auto/i), 'T')
    fireEvent.change(screen.getByLabelText(/año del auto/i), {
      target: { value: '1886.5' },
    })
    fireEvent.submit(
      screen.getByRole('button', { name: 'Guardar cambios' }).closest('form')!,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Completa todos los campos con valores válidos.',
    )

    fireEvent.change(screen.getByLabelText(/año del auto/i), {
      target: { value: '1886' },
    })
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(screen.getByRole('heading', { name: 'Ford T' })).toBeInTheDocument()
    expect(screen.getByText('Año 1886')).toBeInTheDocument()
  })

  it('edita un automóvil existente sin duplicarlo', async () => {
    const user = userEvent.setup()
    renderListaAutos()

    await user.click(screen.getByRole('link', { name: /agregar automóvil/i }))
    await user.type(screen.getByLabelText(/marca del auto/i), 'Toyota')
    await user.type(screen.getByLabelText(/modelo del auto/i), 'Corolla')
    await user.clear(screen.getByLabelText(/año del auto/i))
    await user.type(screen.getByLabelText(/año del auto/i), '2020')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    await user.click(screen.getByRole('link', { name: 'Editar' }))
    expect(screen.getByLabelText(/marca del auto/i)).toHaveValue('Toyota')
    await user.clear(screen.getByLabelText(/marca del auto/i))
    await user.type(screen.getByLabelText(/marca del auto/i), 'Honda')
    await user.clear(screen.getByLabelText(/modelo del auto/i))
    await user.type(screen.getByLabelText(/modelo del auto/i), 'Civic')
    await user.clear(screen.getByLabelText(/año del auto/i))
    await user.type(screen.getByLabelText(/año del auto/i), '2025')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(screen.getAllByRole('article')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Honda Civic' })).toBeInTheDocument()
    expect(screen.queryByText('Toyota Corolla')).not.toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/automoviles\/100\/$/),
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ marca: 'Honda', modelo: 'Civic', anio: 2025 }),
      }),
    )
  })

  it('elimina el automóvil solo tras las dos confirmaciones', async () => {
    const user = userEvent.setup()
    renderListaAutos()

    await user.click(screen.getByRole('link', { name: /agregar automóvil/i }))
    await user.type(screen.getByLabelText(/marca del auto/i), 'Mazda')
    await user.type(screen.getByLabelText(/modelo del auto/i), '3')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const confirm = vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(screen.getByRole('heading', { name: 'Mazda 3' })).toBeInTheDocument()
    expect(confirm).toHaveBeenCalledTimes(2)

    confirm.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(screen.getByText('Aún no hay automóviles')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/automoviles\/100\/$/),
      expect.objectContaining({ method: 'DELETE' }),
    )
  })
})
