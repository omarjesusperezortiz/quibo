/** The home-folder pseudo-project ("Home", "Home 16", "Home-abc123") is not an org repo. */
export function isHomeFolderRepo(name: string): boolean {
  return /^home([\s-]+[\w-]+)?$/i.test(name.trim())
}
