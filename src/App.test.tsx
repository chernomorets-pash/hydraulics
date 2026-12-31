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

async function addWorkOrder(wo: string, client: string, button = 'Save') {
  const user = userEvent.setup()
  location.hash = '#new'
  await user.type(await screen.findByLabelText('Work order number'), wo)
  await user.type(screen.getByLabelText('Client'), client)
  await user.type(screen.getByLabelText('Customer description'), 'Slow boom')
  await user.click(screen.getByRole('button', { name: button }))
  await screen.findByText(`WO ${wo}`)
  return user
}

it('runs one clock at a time and moves a completed job to the log', async () => {
  render(<App store={store} />)
  expect(await screen.findByText('No open jobs')).toBeVisible()
  await addWorkOrder('1001', 'Acme', 'Save and start')
  expect(await screen.findByRole('button', { name: 'Pause 1001' })).toBeVisible()

  const user = await addWorkOrder('1002', 'Beta')
  await user.click(await screen.findByRole('button', { name: 'Start 1002' }))
  expect(await screen.findByRole('button', { name: 'Pause 1002' })).toBeVisible()
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Pause 1001' })).toBeNull())

  await user.click(screen.getByRole('button', { name: 'Completed 1002' }))
  await user.type(screen.getByLabelText('What did you do?'), 'New shaft seal')
  await user.click(screen.getByRole('button', { name: 'Complete job' }))
  await waitFor(() => expect(screen.queryByText('WO 1002')).toBeNull())
  expect(screen.getByText('WO 1001')).toBeVisible()

  location.hash = '#log'
  await user.type(await screen.findByRole('searchbox'), 'beta seal')
  expect(screen.getByRole('link', { name: /WO 1002.*New shaft seal/ })).toBeVisible()
})

it('a stopped edit form does not disturb a running clock', async () => {
  render(<App store={store} />)
  const user = await addWorkOrder('7', 'Acme', 'Save and start')
  await user.click(screen.getByRole('link', { name: /WO 7/ }))
  await user.click(await screen.findByRole('link', { name: 'Edit' }))
  await user.type(await screen.findByLabelText('Unit'), 'Loader')
  await user.click(screen.getByRole('button', { name: 'Save changes' }))
  const detail = await screen.findByRole('article')
  expect(within(detail).getByText(/Acme · Loader/)).toBeVisible()
  expect(within(detail).getByRole('button', { name: 'Pause 7' })).toBeVisible()
})

it('lists the parts of the hub, and only links to what exists', async () => {
  render(<App store={store} />)
  const panel = screen.getByRole('complementary', { name: 'Hub' })
  expect(within(panel).getByRole('link', { name: 'Work orders' })).toHaveAttribute('href', '#jobs')
  expect(within(panel).getByRole('link', { name: 'Test Bench Simulator' })).toHaveAttribute('href', '#bench')
  expect(within(panel).getByText('PVG builds')).toBeVisible()
  expect(within(panel).queryByRole('link', { name: /PVG/ })).toBeNull()
})

it('points at what is missing, and warns about a repeated number', async () => {
  render(<App store={store} />)
  await addWorkOrder('55', 'Acme')
  const user = userEvent.setup()
  location.hash = '#new'
  await user.click(await screen.findByRole('button', { name: 'Save' }))
  expect(screen.getByText('Enter the work order number.')).toBeVisible()
  expect(screen.getByLabelText('Work order number')).toHaveFocus()
  await user.keyboard('55')
  expect(screen.getByText('This number is already used: Acme, open.')).toBeVisible()
})

it('opens the notes to show a wrong reading', async () => {
  render(<App store={store} />)
  const user = userEvent.setup()
  location.hash = '#new'
  await user.type(await screen.findByLabelText('Work order number'), '9')
  await user.type(screen.getByLabelText('Client'), 'Acme')
  await user.click(screen.getByText('Diagnosis notes'))
  await user.click(screen.getByRole('button', { name: '+ System pressure' }))
  await user.type(screen.getByLabelText('System pressure value'), 'high')
  await user.click(screen.getByText('Diagnosis notes'))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByText('Enter a number, such as 2100.')).toBeVisible()
})

it('keeps an unsaved form, and keeps it when saving fails', async () => {
  const user = userEvent.setup()
  location.hash = '#new'
  const view = render(<App store={store} />)
  await user.type(await screen.findByLabelText('Work order number'), '12')
  await user.type(screen.getByLabelText('Client'), 'Acme')
  view.unmount()

  render(<App store={{ ...store, save: () => Promise.reject(new Error('offline')) }} />)
  expect(await screen.findByLabelText('Client')).toHaveValue('Acme')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('not saved')
  expect(loadDraft()?.client).toBe('Acme')
  await user.click(screen.getByRole('button', { name: 'Discard' }))
  await waitFor(() => expect(loadDraft()).toBeNull())
})
