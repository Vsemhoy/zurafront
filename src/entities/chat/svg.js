const namespace = 'http://www.w3.org/2000/svg';
const elements = new Set('svg g defs title desc path rect circle ellipse line polyline polygon text tspan textPath use symbol clipPath mask linearGradient radialGradient stop pattern marker'.split(' '));
const attributes = new Set(('id viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity color font-family font-size font-weight font-style text-anchor dominant-baseline alignment-baseline letter-spacing word-spacing dx dy rotate textLength lengthAdjust offset stop-color stop-opacity gradientUnits gradientTransform spreadMethod fx fy fr patternUnits patternContentUnits patternTransform preserveAspectRatio clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits marker-start marker-mid marker-end markerWidth markerHeight refX refY orient markerUnits vector-effect paint-order overflow visibility display href startOffset method spacing style').split(' '));
const styles = new Set('fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity color font-family font-size font-weight font-style text-anchor dominant-baseline alignment-baseline letter-spacing word-spacing stop-color stop-opacity clip-path mask marker-start marker-mid marker-end vector-effect paint-order overflow visibility display'.split(' '));

export function validateSvgSource(source) {
  if (source.length > 100000) throw new Error('SVG слишком большой для предпросмотра (максимум 100 000 символов).');
  if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source)) throw new Error('DTD, сущности и инструкции обработки SVG отключены.');
}

export function validateSvgValue(value) {
  // Only local paint/clip references; reject CSS escapes and encoded resource tricks.
  const withoutReferences = value.replace(/url\(\s*['"]?#[a-zA-Z_][\w.-]*['"]?\s*\)/g, '');
  if (/[\\<>@]|\/\*|(?:url|expression|var|image-set)\s*\(|(?:https?|data|javascript|file|ftp):|\/\//i.test(withoutReferences)) {
    throw new Error('Внешние ресурсы и активное содержимое в SVG отключены.');
  }
}

export function prepareChatSvg(source) {
  validateSvgSource(source);
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  const root = doc.documentElement;
  if (doc.querySelector('parsererror') || root.localName !== 'svg' || (root.namespaceURI && root.namespaceURI !== namespace)) {
    throw new Error('Не удалось прочитать SVG. Проверьте XML и корневой элемент <svg>.');
  }
  const nodes = [...doc.querySelectorAll('*')];
  if (nodes.length > 2000) throw new Error('В SVG слишком много элементов для предпросмотра.');
  for (const node of nodes) {
    if (!elements.has(node.localName) || (node.namespaceURI && node.namespaceURI !== namespace)) {
      throw new Error(`Элемент ${node.localName} не поддерживается в превью SVG.`);
    }
    for (const attr of [...node.attributes]) {
      if (attr.name === 'xmlns' && attr.value === namespace) continue;
      if (attr.name === 'xmlns:xlink' && attr.value === 'http://www.w3.org/1999/xlink') continue;
      if (!attributes.has(attr.localName) || (attr.prefix && !(attr.prefix === 'xlink' && attr.localName === 'href'))) {
        throw new Error(`Атрибут ${attr.name} не поддерживается в превью SVG.`);
      }
      validateSvgValue(attr.value);
      if (attr.localName === 'href' && !/^#[a-zA-Z_][\w.-]*$/.test(attr.value)) {
        throw new Error('SVG может ссылаться только на элементы внутри себя.');
      }
      if (attr.localName === 'style') {
        for (const declaration of attr.value.split(';').filter((part) => part.trim())) {
          const separator = declaration.indexOf(':');
          if (separator < 0 || !styles.has(declaration.slice(0, separator).trim().toLowerCase())) {
            throw new Error('Это CSS-свойство не поддерживается в превью SVG.');
          }
        }
      }
    }
  }
  root.setAttribute('xmlns', namespace);
  // Serialize only the checked root; the download is the same safe image as the preview.
  return new XMLSerializer().serializeToString(root);
}
