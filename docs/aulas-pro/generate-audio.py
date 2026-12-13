#!/usr/bin/env python3
"""
Gera os 17 arquivos MP3 de narração neural (pt-BR-AntonioNeural) para docs/aulas-pro/audio/
com masterização de voz (loudnorm -16 LUFS, 24 kHz mono, 48 kbps).
"""
import asyncio
import os
import subprocess
import tempfile
import edge_tts

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(BASE_DIR, "audio")
VOICE = "pt-BR-AntonioNeural"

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


async def synth_one(key: str, text: str) -> None:
    out_mp3 = os.path.join(AUDIO_DIR, f"{key}.mp3")
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tf:
        raw_path = tf.name
    try:
        comm = edge_tts.Communicate(text, voice=VOICE, rate="+2%")
        await comm.save(raw_path)
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", raw_path,
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar", "24000", "-ac", "1", "-b:a", "48k",
                out_mp3,
            ],
            check=True,
        )
    finally:
        if os.path.exists(raw_path):
            os.unlink(raw_path)


async def main() -> None:
    os.makedirs(AUDIO_DIR, exist_ok=True)
    # Limita concorrência para evitar throttling do serviço
    sem = asyncio.Semaphore(4)

    async def worker(k: str, t: str) -> None:
        async with sem:
            await synth_one(k, t)
            sz = os.path.getsize(os.path.join(AUDIO_DIR, f"{k}.mp3"))
            print(f"OK {k}.mp3 ({sz / 1024:.1f} KB)")

    await asyncio.gather(*(worker(k, t) for k, t in NARRATIONS.items()))
    total = sum(os.path.getsize(os.path.join(AUDIO_DIR, f"{k}.mp3")) for k in NARRATIONS)
    print(f"AUDIO_DONE: {len(NARRATIONS)} files, {total / 1024:.1f} KB total")


if __name__ == "__main__":
    asyncio.run(main())
