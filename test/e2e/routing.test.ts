import { describe, expect, it } from 'vitest'
import { $fetch, fetch } from '@nuxt/test-utils/e2e'
import { legacyPaths, pages, qualifications, siteUrl } from './routes'

const redirects = [
  ...legacyPaths.flatMap((path) => [path, `${path}/`]),
  '/certyfikat_en-179.pdf',
]

describe('routing (HTTP)', () => {
  it.each(pages)('renders $path with SEO metadata', async (route) => {
    const response = await fetch(route.path, { redirect: 'manual' })
    expect(response.status).toBe(200)

    const html = await response.text()
    expect(html).toContain(`<h1>${route.heading}</h1>`)
    expect(html).toContain(`<title>${route.title}</title>`)
    expect(html).toMatch(
      new RegExp(
        `<link[^>]*rel="canonical"[^>]*href="${siteUrl}${route.path}"`,
      ),
    )
  })

  it.each(redirects)('permanently redirects %s', async (path) => {
    const response = await fetch(path, { redirect: 'manual' })
    expect(response.status).toBe(301)
    expect(response.headers.get('location')).toBe(qualifications.path)
  })

  it('returns 404 for an unknown path', async () => {
    const response = await fetch('/nie-ma-takiej-strony')
    expect(response.status).toBe(404)
  })

  it('lists all pages in the sitemap', async () => {
    const body = await $fetch<string>('/sitemap.xml')
    for (const route of pages) {
      expect(body).toContain(`<loc>${siteUrl}${route.path}</loc>`)
    }
  })
})
