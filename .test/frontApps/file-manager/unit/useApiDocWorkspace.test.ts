import { describe, expect, it } from 'vitest'
import { useApiDocWorkspace } from '../../../../frontApps/apps/file-manager/src/views/ApiDocs/composables/useApiDocWorkspace'

describe('useApiDocWorkspace', () => {
  it('opens a new method tab and activates it', () => {
    const workspace = useApiDocWorkspace()
    workspace.openMethod(1, '/users', 'GET', 'List users')
    expect(workspace.openedTabs.value).toHaveLength(1)
    expect(workspace.activeTabId.value).toBe('1:/users:GET')
    expect(workspace.openedTabs.value[0].title).toBe('List users')
  })

  it('activates an existing tab instead of duplicating it', () => {
    const workspace = useApiDocWorkspace()
    workspace.openMethod(1, '/users', 'GET')
    workspace.openMethod(1, '/users', 'GET')
    expect(workspace.openedTabs.value).toHaveLength(1)
    expect(workspace.activeTabId.value).toBe('1:/users:GET')
  })

  it('closes the active tab and falls back to a neighbor', () => {
    const workspace = useApiDocWorkspace()
    workspace.openMethod(1, '/users', 'GET')
    workspace.openMethod(1, '/users/{id}', 'GET')
    workspace.closeTab('1:/users:GET')
    expect(workspace.openedTabs.value).toHaveLength(1)
    expect(workspace.activeTabId.value).toBe('1:/users/{id}:GET')
  })

  it('clears active tab id when closing the last tab', () => {
    const workspace = useApiDocWorkspace()
    workspace.openMethod(1, '/users', 'GET')
    workspace.closeTab('1:/users:GET')
    expect(workspace.openedTabs.value).toHaveLength(0)
    expect(workspace.activeTabId.value).toBeNull()
  })

  it('toggles favorites', () => {
    const workspace = useApiDocWorkspace()
    workspace.openMethod(1, '/users', 'GET')
    workspace.toggleFavorite('1:/users:GET')
    expect(workspace.favorites.value.has('1:/users:GET')).toBe(true)
    workspace.toggleFavorite('1:/users:GET')
    expect(workspace.favorites.value.has('1:/users:GET')).toBe(false)
  })

  it('toggles collapsed tags', () => {
    const workspace = useApiDocWorkspace()
    workspace.toggleCollapsedTag('1:users')
    expect(workspace.collapsedTags.value.has('1:users')).toBe(true)
    workspace.toggleCollapsedTag('1:users')
    expect(workspace.collapsedTags.value.has('1:users')).toBe(false)
  })

  it('stores and retrieves tab debug states', () => {
    const workspace = useApiDocWorkspace()
    const state = { body: '{}' }
    workspace.setDebugState('1:/users:GET', state)
    expect(workspace.getDebugState('1:/users:GET')).toStrictEqual(state)
    expect(workspace.getDebugState('missing')).toBeNull()
  })

  it('removes tabs from another service without affecting other tabs', () => {
    const workspace = useApiDocWorkspace()
    workspace.openMethod(1, '/users', 'GET')
    workspace.openMethod(2, '/orders', 'POST')
    workspace.clearTabsByService(1)
    expect(workspace.openedTabs.value).toHaveLength(1)
    expect(workspace.openedTabs.value[0].id).toBe('2:/orders:POST')
    expect(workspace.activeTabId.value).toBe('2:/orders:POST')
  })

  it('resets workspace to initial state', () => {
    const workspace = useApiDocWorkspace()
    workspace.setActiveService(1)
    workspace.openMethod(1, '/users', 'GET')
    workspace.toggleFavorite('1:/users:GET')
    workspace.toggleCollapsedTag('1:users')
    workspace.reset()
    expect(workspace.activeServiceId.value).toBeNull()
    expect(workspace.openedTabs.value).toHaveLength(0)
    expect(workspace.activeTabId.value).toBeNull()
    expect(workspace.favorites.value.size).toBe(0)
    expect(workspace.collapsedTags.value.size).toBe(0)
  })
})
