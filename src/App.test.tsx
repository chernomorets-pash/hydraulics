import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { createBrowserStore } from './storage/browserStore'
import { keepDrafts, loadDraft } from './storage/drafts'
import type { JobStore } from './storage/store'

let store: JobStore
let n = 0
beforeEach(async () => {
  location.hash = ''
  keepDrafts({})
  vi.stubGlobal('scrollTo', () => {})
  store = await createBrowserStore(`test-${n++}`)
})

async function logFault(machine: string, symptoms: string) {
  const user = userEvent.setup()
  location.hash = '#new'
  await user.type(await screen.findByLabelText('Machine'), machine)
  await user.type(screen.getByLabelText('Symptoms'), symptoms)
  await user.click(screen.getByRole('button', { name: 'Save job' }))
  await screen.findByRole('heading', { name: machine })
  return user
}

it('logs, finds, edits and deletes a fault', async () => {
  render(<App store={store} />)
  expect(await screen.findByText('No faults logged yet')).toBeVisible()
  const user = await logFault('Loader 7', 'Drifts down')

  await user.click(screen.getByRole('link', { name: 'Edit' }))
  await user.click(await screen.findByRole('button', { name: '+ System pressure' }))
  await user.type(screen.getByLabelText('System pressure value'), '3000')
  expect(screen.getByText('207 bar')).toBeVisible()
  await user.type(screen.getByLabelText('Cause'), 'Worn piston seal')
  await user.click(screen.getByRole('button', { name: 'Save job' }))
  const detail = await screen.findByRole('article')
  expect(within(detail).getByText('Worn piston seal')).toBeVisible()

  await user.type(screen.getByRole('searchbox'), 'gearbox')
  expect(screen.getByText(/No jobs match/)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Clear search and filters' }))

  await user.click(screen.getByRole('button', { name: 'Delete' }))
  await user.click(screen.getByRole('button', { name: 'Delete for good' }))
  expect(await screen.findByText('No faults logged yet')).toBeVisible()
})

it('points at what is missing instead of saving', async () => {
  const user = userEvent.setup()
  location.hash = '#new'
  render(<App store={store} />)
  await user.click(await screen.findByRole('button', { name: 'Save job' }))
  expect(screen.getByText('Enter the machine.')).toBeVisible()
  expect(screen.getByLabelText('Machine')).toHaveFocus()
})

it('keeps an unsaved form, and keeps it when saving fails', async () => {
  const user = userEvent.setup()
  location.hash = '#new'
  const view = render(<App store={store} />)
  await user.type(await screen.findByLabelText('Machine'), 'Crane')
  await user.type(screen.getByLabelText('Symptoms'), 'Jerky')
  view.unmount()

  render(<App store={{ ...store, save: () => Promise.reject(new Error('offline')) }} />)
  expect(await screen.findByLabelText('Machine')).toHaveValue('Crane')
  await user.click(screen.getByRole('button', { name: 'Save job' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('not saved')
  expect(loadDraft()?.machine).toBe('Crane')

  await user.click(screen.getByRole('button', { name: 'Discard changes' }))
  await waitFor(() => expect(loadDraft()).toBeNull())
})

it('starts a clean form after a save', async () => {
  render(<App store={store} />)
  await logFault('Press 1', 'Slow')
  await logFault('Press 2', 'Noisy')
  expect(within(screen.getByRole('main')).getAllByRole('link', { name: /Press/ })).toHaveLength(2)
})
