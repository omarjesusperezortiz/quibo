import { expect, it } from 'vitest'
import { previewsInDescription } from './pull-request-previews'

it('reads the previews a pull request lists and no other link', () => {
  const marked = `See https://docs.example.com/guide
<!-- web-preview -->
## Previews
Updated \`abc1234\`. Build success, [log](https://ci.example.com/1).
- \`shop\`: https://12.shop.example.com
- \`admin\`: no preview domain
- \`blog\`: https://12.blog.example.com/new.
<!-- /web-preview -->
https://after.example.com`
  expect(previewsInDescription(marked)).toEqual([
    { name: 'shop', url: 'https://12.shop.example.com/' },
    { name: 'blog', url: 'https://12.blog.example.com/new' }
  ])
  expect(
    previewsInDescription(`## Preview
[Shop](https://a.example.com) [Inspect](https://b.example.com) https://github.com/acme/shop
http://plain.example.com https://user:pass@c.example.com
## Notes
https://d.example.com`)
  ).toEqual([{ name: 'Shop', url: 'https://a.example.com/' }])
  expect(previewsInDescription('Preview: https://a.example.com')).toEqual([])
})
