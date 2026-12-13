#!/usr/bin/env python3
"""
Gera os 17 arquivos MP3 de narração para docs/aulas-pro/audio/ no padrão dos
melhores vídeos do canal:
- Cascata: gemini-3.8-flash-tts -> gemini-3.8-flash-lite-tts -> edge-tts Neural PT-BR
- Masterização FFmpeg: highpass=f=75, loudnorm=I=-14:TP=-2:LRA=11 (EBU R128, 48 kHz, 64 kbps mono)
"""
import asyncio
import base64
import json
import os
import subprocess
import tempfile
import urllib.error
import urllib.request

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(BASE_DIR, "audio")
API_KEY = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_AI_API_KEY")
GEMINI_MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]
VOICE_NAME = "Charon"
STYLE_PROMPT = (
    "Português brasileiro natural, dicção impecável de professor sênior de engenharia de software, "
    "tom sóbrio, claro, preciso e didático, ritmo confortável de estúdio."
)

NARRATIONS = {
    "index_0": "Bem-vindo à Trilha Técnica Avançada de Intent-Driven Development. Aqui tratamos o IDD como disciplina de engenharia determinística sobre código gerado por modelos de linguagem, sem marketing e com foco no que está provado em código.",
    "index_1": "As aulas um a quatro cobrem o que já roda hoje no repositório idd-ide: arquitetura, YAML com dicionário estrito, Fase zero com SHA-256 e cerca estática via AST e LSP. As aulas cinco e seis detalham o roadmap E05 a E10 com PBT, Z3, GitHub Actions e CODEOWNERS. A aula sete entrega um gerador pronto para aplicar o protocolo hoje em qualquer stack.",
    "01_0": "Nesta aula um, definimos o problema central: modelos de linguagem geram código plausível em alta velocidade, mas sem memória formal de invariantes. O IDD coloca contratos versionados, cercas estáticas e verificação determinística entre o prompt e o merge.",
    "01_1": "Use o inspetor de camadas abaixo para separar com clareza o que já está implementado e testado hoje — CLI com SQLite, eslint-plugin-idd, servidor LSP e Fase zero — do que pertence ao roadmap Fable de E05 a E10.",
    "01_2": "Guarde a distinção epistêmica mais importante do curso: ferramentas determinísticas verificam aderência ao contrato. Mas validar se o contrato expressa a necessidade real do negócio continua sendo responsabilidade humana.",
    "02_0": "Na aula dois, trabalhamos contratos YAML e Dicionário Ubíquo. YAML é legível para revisão em Pull Request, mas parsers YAML um ponto um escondem armadilhas como o Norway problem, onde valores sem aspas viram booleanos.",
    "02_1": "Teste os presets no laboratório abaixo. Observe como termos fora do Dicionário Ubíquo e invariantes vagas são bloqueados de forma determinística antes que qualquer linha de código seja gerada.",
    "03_0": "Na aula três, vemos por que a Fase zero congela decisões arquiteturais antes da implementação. No piloto racha-conta, o gate um valida cinquenta e três decisões com integridade SHA-256.",
    "03_1": "No laboratório abaixo, sele a baseline e altere um único caractere em qualquer decisão. Ao clicar em Verificar Gate um, o SHA-256 real detecta a adulteração e propaga a quebra pela cadeia.",
    "04_0": "Na aula quatro, entramos na cerca estática: visitantes AST no eslint-plugin-idd aplicam regras como INV-ENCAP-01, enquanto o servidor LSP entrega diagnósticos via JSON-RPC em tempo real na IDE.",
    "04_1": "Use o Bypass Lab abaixo para ver onde regras AST sintáticas falham: aliasing de referência, Reflect ponto set e type assertions as any. É por isso que combinamos AST com campos privados reais, tsc strict e testes.",
    "05_0": "Na aula cinco, abordamos a entrega E05 do roadmap Fable: Property-Based Testing com fast-check e provas formais UNSAT com o solver Z3.",
    "05_1": "Execute o gerador PBT contra a implementação em ponto flutuante e observe o shrinking reduzir o bug ao menor contraexemplo. Depois compare com o modelo SMT-LIB2 ao lado e lembre: Z3 prova o modelo, não a tradução para o runtime.",
    "06_0": "Na aula seis, levamos os checks locais para o GitHub Actions como portão obrigatório de merge. Sem CODEOWNERS e Branch Protection, um agente poderia relaxar o próprio teste ou workflow para deixar o CI verde.",
    "06_1": "Simule os três cenários de Pull Request abaixo e observe o exit code de cada etapa. Por fim, lembre da fronteira R5: invariantes críticas de negócio devem ser garantidas no backend, nunca apenas no navegador.",
    "07_0": "Na aula sete, você vê como adotar o protocolo IDD hoje em produção em qualquer stack — TypeScript, Python, Go ou Java — usando apenas Git, YAML, GitHub Actions, CODEOWNERS e auditoria em um segundo chat limpo.",
    "07_1": "Selecione sua stack, informe o nome do serviço e o time CODEOWNERS. O gerador monta na hora os quatro artefatos prontos para copiar ou baixar em Markdown."
}

QUOTA_EXHAUSTED = set()


def call_gemini_tts_rest(model: str, text: str) -> bytes:
    url = "https://generativelanguage.googleapis.com/v1beta/interactions"
    payload = {
        "model": model,
        "input": [{
            "type": "user_input",
            "content": [{
                "type": "text",
                "text": text,
                "annotations": [{
                    "type": "speech_metadata",
                    "style": STYLE_PROMPT,
                }],
            }],
        }],
        "generation_config": {
            "speech_config": [{"voice": VOICE_NAME}],
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"x-goog-api-key": API_KEY, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=75) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    for container_key in ("steps", "outputs"):
        for item in reversed(data.get(container_key, [])):
            if not isinstance(item, dict):
                continue
            if item.get("type") == "audio" and item.get("data"):
                return base64.b64decode(item["data"])
            content = item.get("content", [])
            if isinstance(content, list):
                for part in content:
                    if isinstance(part, dict) and part.get("type") == "audio" and part.get("data"):
                        return base64.b64decode(part["data"])
    raise RuntimeError(f"No audio payload returned by {model}")


def master_to_mp3(src_path: str, out_mp3: str) -> None:
    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", src_path,
            "-af", "highpass=f=75,loudnorm=I=-14:TP=-2:LRA=11",
            "-c:a", "libmp3lame", "-b:a", "64k", "-ar", "48000", "-ac", "1",
            out_mp3,
        ],
        check=True,
    )


def synth_one(key: str, text: str) -> str:
    out_mp3 = os.path.join(AUDIO_DIR, f"{key}.mp3")
    raw_ext = ".wav"
    audio_bytes = None
    engine = None

    if API_KEY:
        for model in GEMINI_MODELS:
            if model in QUOTA_EXHAUSTED:
                continue
            try:
                audio_bytes = call_gemini_tts_rest(model, text)
                engine = model
                break
            except urllib.error.HTTPError as e:
                if e.code in (402, 429):
                    QUOTA_EXHAUSTED.add(model)
                    continue
                raise

    with tempfile.NamedTemporaryFile(suffix=raw_ext if audio_bytes else ".mp3", delete=False) as tf:
        raw_path = tf.name

    try:
        if audio_bytes:
            with open(raw_path, "wb") as f:
                f.write(audio_bytes)
        else:
            import edge_tts
            engine = "edge-tts:pt-BR-AntonioNeural"
            asyncio.run(edge_tts.Communicate(text, voice="pt-BR-AntonioNeural", rate="+0%").save(raw_path))
        master_to_mp3(raw_path, out_mp3)
    finally:
        if os.path.exists(raw_path):
            os.unlink(raw_path)

    return engine


def main() -> None:
    os.makedirs(AUDIO_DIR, exist_ok=True)
    counts = {}
    for key, text in NARRATIONS.items():
        eng = synth_one(key, text)
        counts[eng] = counts.get(eng, 0) + 1
        sz = os.path.getsize(os.path.join(AUDIO_DIR, f"{key}.mp3"))
        print(f"OK {key}.mp3 ({sz / 1024:.1f} KB) [{eng}]", flush=True)
    total = sum(os.path.getsize(os.path.join(AUDIO_DIR, f"{k}.mp3")) for k in NARRATIONS)
    print(f"AUDIO_DONE: {len(NARRATIONS)} files, {total / 1024:.1f} KB total, engines={counts}")


if __name__ == "__main__":
    main()
