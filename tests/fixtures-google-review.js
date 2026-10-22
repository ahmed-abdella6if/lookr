// Shared by the JS unit tests and the database tests, so both validators are held to
// exactly the same cases.

/** [input, expected stored value] */
export const VALID = [
  ['https://g.page/r/CbX1a2B3c4D5EAE/review', 'https://g.page/r/CbX1a2B3c4D5EAE/review'],
  ['https://g.page/northline-cairo', 'https://g.page/northline-cairo'],
  ['https://maps.app.goo.gl/AbC123xyz', 'https://maps.app.goo.gl/AbC123xyz'],
  ['maps.app.goo.gl/AbC123xyz', 'https://maps.app.goo.gl/AbC123xyz'],
  ['http://maps.app.goo.gl/AbC123xyz', 'https://maps.app.goo.gl/AbC123xyz'],
  ['  https://goo.gl/maps/Xy7Zq  ', 'https://goo.gl/maps/Xy7Zq'],
  ['https://www.google.com/maps/place/Northline/@30.04,31.23,17z/data=!4m6', 'https://www.google.com/maps/place/Northline/@30.04,31.23,17z/data=!4m6'],
  ['https://www.google.com.eg/maps/place/Studio+Form', 'https://www.google.com.eg/maps/place/Studio+Form'],
  ['https://google.co.uk/maps?cid=123456789', 'https://google.co.uk/maps?cid=123456789'],
  ['https://maps.google.com/?cid=123456789', 'https://maps.google.com/?cid=123456789'],
  ['https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4', 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4'],
  ['https://search.google.com/local/reviews?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4', 'https://search.google.com/local/reviews?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4'],
]

export const INVALID = [
  '',
  'javascript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'https://evil.example/maps',
  'https://google.com.evil.example/maps/place/x',
  'https://www.google.com.evil.example/maps',
  'https://maps.app.goo.gl.evil.example/x',
  'https://g.page@evil.example/r/x/review',
  'https://evil.example/?u=https://g.page/r/x/review',
  'https://www.google.com/search?q=northline',
  'https://www.google.com/mapsfake',
  'https://facebook.com/northline',
  'ftp://maps.app.goo.gl/AbC',
  'https://maps.app.goo.gl/',
  'https://g.page/r/abc review',
  'https://g.page/r/"onmouseover="x',
  `https://g.page/r/${'a'.repeat(2100)}`,
]
