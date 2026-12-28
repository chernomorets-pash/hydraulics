import { COMPONENTS, newestFirst, type Component, type Job } from './job'

export interface Filters {
  text: string
  component: Component | ''
  status: Job['status'] | ''
}

function haystack(j: Job): string {
  return [
    j.machine, j.serial, COMPONENTS[j.component], j.symptoms, j.firstGuess, j.cause, j.fix,
    j.parts, j.lesson, j.date, ...j.readings.map((r) => r.label),
  ].join('\n').toLowerCase()
}

/** Every word must appear somewhere in the job, in any order. */
export function filterJobs(jobs: Job[], f: Filters): Job[] {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean)
  return jobs
    .filter((j) => (!f.component || j.component === f.component) && (!f.status || j.status === f.status))
    .filter((j) => {
      const text = haystack(j)
      return words.every((w) => text.includes(w))
    })
    .sort(newestFirst)
}
