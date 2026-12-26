const fs=require('node:fs')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const classify=vm.runInNewContext(fs.readFileSync('planejamed-focus-ext/classify.js','utf8')+'\nclassify',{URL})
const session={origin:'https://planejamed-github.vercel.app',subject:'As quatro operações e expressões numéricas',discipline:'Matemática',keywords:{topic:[]},materialDomains:[]}
const cases=[
 ['https://www.google.com.br/search?q=express%C3%B5es+num%C3%A9ricas','study'],
 ['https://www.google.com/search?q=regras+de+sinais','research'],
 ['https://www.google.com/search?q=calculadora','tool'],
 ['https://www.youtube.com/watch?v=abc','unknown'],
 ['https://www.youtube.com/watch?v=abc','study','Aula de matemática'],
 ['https://www.youtube.com/shorts/abc','study','Matemática em um minuto'],
 ['https://www.youtube.com/shorts/def','possible','Compilação de memes'],
 ['https://www.youtube.com/shorts/ghi','unknown'],
 ['https://exemplo.org/estudo.pdf','research'],
 ['https://site.test/fisica','other'],
 ['https://site.test/questoes/matematica','practice'],
 ['https://planejativo.com.br.exemplo.org','unknown'],
 ['https://planejamed-github.vercel.app/questoes','practice'],
 ['about:blank','unknown'],['file:///local','unknown'],
 ['https://site.test','unknown','Matemática',true],
]
for(const [url,expected,title='',incognito=false] of cases){
 const result=classify({url,title,incognito},session)
 assert.equal(result.category,expected,url)
 assert.deepEqual(Object.keys(result),['category','confidence'])
}
console.log('Classificação local OK',cases.length)
