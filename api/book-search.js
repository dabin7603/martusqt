module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const q = String(req.query?.q || '').trim();
  if (!q) {
    return res.status(400).json({ ok: false, error: '검색어를 입력해 주세요.' });
  }

  const kakaoKey = process.env.KAKAO_REST_API_KEY;
  if (!kakaoKey) {
    return res.status(500).json({
      ok: false,
      error: 'KAKAO_REST_API_KEY 환경변수가 설정되지 않았습니다.',
    });
  }

  try {
    const url = `https://dapi.kakao.com/v3/search/book?query=${encodeURIComponent(q)}&size=10`;
    const response = await fetch(url, {
      headers: {
        Authorization: `KakaoAK ${kakaoKey}`,
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({
        ok: false,
        error: `카카오 책 검색 오류 (${response.status})`,
      });
    }

    const data = await response.json();
    const docs = Array.isArray(data?.documents) ? data.documents : [];

    const items = docs.map((doc) => {
      const price =
        typeof doc.sale_price === 'number' && doc.sale_price > 0
          ? doc.sale_price
          : typeof doc.price === 'number' && doc.price > 0
            ? doc.price
            : 0;
      const authors = Array.isArray(doc.authors) ? doc.authors.join(', ') : '';
      const cover = String(doc.thumbnail || '').replace(/^http:\/\//i, 'https://');
      return {
        title: String(doc.title || '').trim(),
        authors,
        publisher: String(doc.publisher || '').trim(),
        price,
        listPrice: typeof doc.price === 'number' ? doc.price : 0,
        cover,
        isbn: String(doc.isbn || '').trim(),
        url: String(doc.url || '').trim(),
      };
    });

    return res.status(200).json({ ok: true, items });
  } catch (err) {
    console.error('Book search error:', err);
    return res.status(500).json({ ok: false, error: err.message || '도서 검색 중 오류' });
  }
};
