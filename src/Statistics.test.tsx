import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { createBrowserStore } from './storage/browserStore'
import type { JobStore } from './storage/store'

let store: JobStore
let n = 0
beforeEach(async () => {
  location.hash = '#stats'
  localStorage.clear()
  vi.stubGlobal('scrollTo', () => {})
  store = await createBrowserStore(`stats-${n++}`)
})

async function addTest(model: string, client: string, flows: string[]) {
  const user = userEvent.setup()
  location.hash = '#newtest'
  await user.type(await screen.findByLabelText('Model code'), model)
  await user.type(screen.getByLabelText('Client'), client)
  for (const [i, f] of flows.entries()) await user.type(screen.getByLabelText(new RegExp(`^Line ${i + 1} Flow( A)?, gpm`)), f)
  await user.click(screen.getByRole('button', { name: 'Save test' }))
  await screen.findByRole('article')
  return user
}

it('adds tests, finds one type and compares it', async () => {
  render(<App store={store} />)
  expect(await screen.findByText('No tests yet')).toBeVisible()
  await addTest('90R100HF1', 'Acme', ['30', '30', '29', '27'])
  await addTest('90R100EA1', 'Beta', ['31', '30', '29', '28'])
  const user = await addTest('A2FM160', 'Gamma', ['21'])

  location.hash = '#stats'
  await screen.findByRole('searchbox')
  const table = screen.getByRole('table')
  expect(within(table).getAllByRole('row')).toHaveLength(4)
  expect(screen.queryByRole('region', { name: 'Comparison' })).toBeNull()

  await user.selectOptions(screen.getByLabelText('Pump or motor'), 'unit:90 Series 100 cc')
  expect(within(screen.getByRole('table')).queryByText('Gamma')).toBeNull()
  expect(within(screen.getByRole('region', { name: 'Comparison' })).getByText('2 tests at 1200 rpm')).toBeVisible()

  await user.type(screen.getByRole('searchbox'), 'beta')
  await user.click(screen.getByRole('link', { name: 'Beta' }))
  expect(await screen.findByRole('heading', { name: '90 Series 100 cc' })).toBeVisible()
  // The way back keeps the search.
  await user.click(screen.getByRole('link', { name: 'All tests' }))
  expect(await screen.findByRole('searchbox')).toHaveValue('beta')
})

it('keeps the form when saving fails', async () => {
  const user = userEvent.setup()
  location.hash = '#newtest'
  render(<App store={{ ...store, saveTest: () => Promise.reject(new Error('offline')) }} />)
  await user.type(await screen.findByLabelText('Model code'), 'H1P210LAAA')
  await user.click(screen.getByRole('button', { name: 'Save test' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('not saved')
  expect(screen.getByLabelText('Unit')).toHaveValue('H1P 210 cc')
})
