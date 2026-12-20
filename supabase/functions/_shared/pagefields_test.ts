import { assertEquals } from 'jsr:@std/assert@1'
import { fromRecipeFields } from './pagefields.ts'

// A small page in the layout kwestiasmaku.com uses (Drupal recipe fields), written for this test.
const PAGE = `<html lang="pl"><head>
<meta property="og:title" content="Kotlety z piekarnika" />
<meta property="og:image" content="https://example.com/files/kotlety.jpg" />
</head><body>
<h1 class="przepis page-header">Kotlety z piekarnika</h1>
<div class="field field-name-field-ilosc-porcji field-type-text field-label-hidden">
4 porcje  </div>
<div class="field field-name-field-skladniki field-type-text-long field-label-hidden">
<ul>
<li>
500 g mięsa mielonego</li>
<li>
1 jajko</li>
<li>
sól i pieprz &amp; zioła</li>
</ul>
</div>
<h3 class="field-label">Przygotowanie</h3>
<div class="field field-name-field-przygotowanie field-type-text-long field-label-above">
<ul>
<li>
Wymieszać mięso z jajkiem. <strong>Doprawić</strong>.</li>
<li>
Piec 25 minut w 200°C.</li>
</ul>
</div>
<div class="field field-name-field-propozycja-podania field-type-text-long field-label-above">
<ul><li>ziemniaki</li></ul>
</div>
</body></html>`

Deno.test('reads a recipe laid out in Drupal recipe fields', () => {
  const r = fromRecipeFields(PAGE)
  assertEquals(r?.title, 'Kotlety z piekarnika')
  assertEquals(r?.servings, 4)
  assertEquals(r?.ingredients, ['500 g mięsa mielonego', '1 jajko', 'sól i pieprz & zioła'])
  assertEquals(r?.steps, ['Wymieszać mięso z jajkiem. Doprawić.', 'Piec 25 minut w 200°C.'])
  assertEquals(r?.image, 'https://example.com/files/kotlety.jpg')
})

Deno.test('ignores pages without both ingredient and step fields', () => {
  assertEquals(fromRecipeFields('<html><body><h1>Hello</h1><ul><li>a</li></ul></body></html>'), null)
  const noSteps = PAGE.replace(/field-name-field-przygotowanie/, 'field-name-field-other')
  assertEquals(fromRecipeFields(noSteps), null)
})

Deno.test('leaves servings empty when the page does not say', () => {
  const r = fromRecipeFields(PAGE.replace('4 porcje', 'dla rodziny'))
  assertEquals(r?.servings, null)
})

Deno.test('reads every ingredient group, not just the first list', () => {
  const grouped = PAGE.replace(
    '</ul>\n</div>\n<h3',
    '</ul>\n<div class="wyroznione">\nSos</div>\n<ul>\n<li>200 ml śmietany</li>\n<li>1 łyżka masła</li>\n</ul>\n</div>\n<h3',
  )
  const r = fromRecipeFields(grouped)
  assertEquals(r?.ingredients, ['500 g mięsa mielonego', '1 jajko', 'sól i pieprz & zioła', '200 ml śmietany', '1 łyżka masła'])
  assertEquals(r?.steps.length, 2)
})
