import dotenv from 'dotenv';
import express from 'express';

dotenv.config();

const PORT = process.env.PORT || 6666;

if (!process.env.OPENAI_API_KEY) {
  console.error('请在环境变量中设置 OPENAI_API_KEY');
  process.exit(1);
}

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

const callOpenAIHttp = async ({ messages, model, temperature, timeoutMs = 15000 }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`OpenAI HTTP ${resp.status}: ${text}`);
    }

    const data = await resp.json();
    return data;
  } finally {
    clearTimeout(timer);
  }
};

app.post('/chat', async (req, res) => {
  const { messages, model = 'gpt-4o-mini', temperature = 0.7 } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages 必须是非空数组' });
  }

  try {
    console.log('[chat] 请求收到', {
      count: messages.length,
      model,
      temperature,
      firstMsg: messages[0],
    });

    const completion = await callOpenAIHttp({ messages, model, temperature });

    const reply = completion.choices?.[0]?.message;
    console.log('[chat] 调用成功', {
      replyPreview: reply?.content?.slice(0, 80),
      usage: completion.usage,
    });
    res.json({
      reply,
      usage: completion.usage,
    });
  } catch (error) {
    console.error('OpenAI 调用失败', error);
    const status = error?.status ?? 500;
    res.status(status).json({
      error: 'OpenAI 调用失败',
      detail: error?.message,
    });
  }
});

app.use((req, res) => {
  res.status(404).json({ error: 'not found' });
});

app.listen(PORT, () => {
  console.log(`Chat API server listening on http://localhost:${PORT}`);
});

