import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'
import {
  createPage,
  getBrowser,
  url,
  waitForHydration,
} from '@nuxt/test-utils/e2e'
import type { Browser } from 'playwright-core'
import { home, legacyPaths, qualifications, siteUrl } from './routes'

type NuxtPage = Awaited<ReturnType<typeof createPage>>
type Route = typeof home
type TestWindow = Window & {
  spaMarker?: boolean
  useNuxtApp: () => { $router: { push: (to: string) => Promise<unknown> } }
}

const poll = { timeout: 10_000 }

describe('client-side navigation', () => {
  let browser: Browser
  let page: NuxtPage
  let errors: string[]

  beforeAll(async () => {
    browser = await getBrowser()
  })

  afterAll(async () => {
    await browser?.close()
  })

  beforeEach(async () => {
    errors = []
    page = await createPage(undefined, {
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(15_000)

    // Bez zewnętrznych usług (analityka, CDN, statystyki GitHub) w testach.
    const origin = new URL(url('/')).origin
    await page.route(
      ({ origin: target, pathname }) =>
        target !== origin ||
        pathname === '/api' ||
        pathname.startsWith('/api/'),
      (route) => route.fulfill({ status: 204 }),
    )

    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      const text = message.text()
      if (
        (message.type() === 'error' &&
          !text.startsWith('Failed to load resource')) ||
        /hydration/i.test(text)
      ) {
        errors.push(text)
      }
    })
  })

  afterEach(async () => {
    await page?.close()
    expect(errors).toEqual([])
  })

  // Znacznik znika przy pełnym przeładowaniu strony.
  const markPage = () =>
    page.evaluate(() => {
      ;(window as unknown as TestWindow).spaMarker = true
    })

  async function open(path: string) {
    await page.goto(url(path), { waitUntil: 'hydration' })
    await markPage()
  }

  const navLink = (route: Route) =>
    page.locator(`a.nav-link[href="${route.path}"]`)
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY))

  async function expectRoute(route: Route) {
    await expect
      .poll(
        () =>
          page.evaluate(() => ({
            path: location.pathname,
            heading: document.querySelector('h1')?.textContent,
            title: document.title,
            canonical: document
              .querySelector('link[rel="canonical"]')
              ?.getAttribute('href'),
            active: [
              ...document.querySelectorAll(
                'a.nav-link.router-link-exact-active',
              ),
            ].map((link) => link.getAttribute('href')),
            spa: (window as unknown as TestWindow).spaMarker,
          })),
        poll,
      )
      .toEqual({
        ...route,
        canonical: `${siteUrl}${route.path}`,
        active: [route.path],
        spa: true,
      })
  }

  it('navigates with the menu and the logo without reloading', async () => {
    await open(home.path)
    await expectRoute(home)

    await navLink(qualifications).click()
    await expectRoute(qualifications)

    await navLink(home).click()
    await expectRoute(home)

    await navLink(qualifications).click()
    await expectRoute(qualifications)

    await page.locator('a.navbar-brand').click()
    await expectRoute(home)
  })

  it('supports back and forward and restores the scroll position', async () => {
    await open(qualifications.path)
    await page.evaluate(() => window.scrollTo(0, 600))
    await expect.poll(scrollY, poll).toBe(600)

    await navLink(home).click()
    await expectRoute(home)
    await expect.poll(scrollY, poll).toBe(0)

    await page.goBack()
    await expectRoute(qualifications)
    await expect.poll(scrollY, poll).toBe(600)

    await page.goForward()
    await expectRoute(home)
  })

  it.each(legacyPaths)('redirects %s on the client', async (path) => {
    await open(home.path)
    await page.evaluate(async (to) => {
      await (window as unknown as TestWindow).useNuxtApp().$router.push(to)
    }, path)
    await expectRoute(qualifications)
  })

  it('opens a legacy path directly and survives a reload', async () => {
    await open('/kuvi/')
    await expectRoute(qualifications)

    await page.reload()
    await waitForHydration(page, url(qualifications.path), 'hydration')
    await markPage()
    await expectRoute(qualifications)
  })
})
