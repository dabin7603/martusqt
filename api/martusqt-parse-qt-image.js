module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method Not Allowed' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.',
    });
  }

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const rawImage = String(payload.imageBase64 || '').trim();
    const mimeType = String(payload.mimeType || 'image/jpeg').trim();

    if (!rawImage) {
      return res.status(400).json({ ok: false, error: '이미지 데이터가 비어 있습니다.' });
    }

    const base64Data = rawImage.includes(',') ? rawImage.split(',')[1] : rawImage;
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const prompt = [
      '첨부한 한국어 QT(큐티) 책/전자책 페이지 사진에서 아래 3가지만 정확히 추출해 JSON으로 응답해 주세요.',
      '규칙:',
      '1. 날짜(date)는 추출하지 마세요. (사용자가 직접 선택한 날짜를 사용합니다.)',
      '2. title: 상단 큰 제목(예: "예수님과 같은 섬김")만 넣으세요.',
      '3. reference: 성경 본문 범위(예: "요한삼서 1장 9~15절")만 넣으세요.',
      '4. body: 왼쪽 "성경 본문" 영역의 실제 성경 구절만 추출하세요.',
      '   - 오른쪽 "해설" 영역은 반드시 제외하세요.',
      '   - "묵상을 위한 기도", 찬송가 정보, 페이지 번호, 소제목, 대각선 워터마크(예: KYOBO eBook, 숫자, 날짜)는 모두 제외하세요.',
      '   - 각 절은 번호로 시작하고 절마다 줄바꿈(\\n)하여 정리하세요. (예: "9 내가 두어 자를...")',
      '5. 반드시 아래 JSON 형식으로만 응답하고 다른 설명은 쓰지 마세요:',
      '{"title":"","reference":"","body":""}'
    ].join('\n');

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: 'MINIMAL' },
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return res.status(response.status).json({
        ok: false,
        error: `이미지 분석 오류 (${response.status})${errText ? ': ' + errText.slice(0, 120) : ''}`,
      });
    }

    const data = await response.json();
    const rawText =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned || '{}');
    return res.status(200).json({
      ok: true,
      title: String(parsed.title || '').trim(),
      reference: String(parsed.reference || '').trim(),
      body: String(parsed.body || '').trim(),
    });
  } catch (err) {
    console.error('parse-qt-image error:', err);
    return res.status(500).json({ ok: false, error: err.message || '사진 분석 중 오류가 발생했습니다.' });
  }
};
