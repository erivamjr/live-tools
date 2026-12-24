import { Volume2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SectionMenu } from "@/components/section-menu";
import { announce, followText, queueLimit } from "./filters";
import type { useChatSpeech } from "./use-chat-speech";
import { GeminiPreview } from "./gemini-preview";
import { geminiVoices } from "../../shared/gemini-voices";

const sections = { voice: "Voz e áudio", phrase: "Frase do bot", followers: "Novos seguidores", filters: "Filtros", queue: "Fila" };

export function ChatSpeechPanel({ reader }: { reader: ReturnType<typeof useChatSpeech> }) {
  const [section, setSection] = useState<keyof typeof sections>("voice");
  const { settings, voices, supported, windowsVoice, useWindows, selectWindows, geminiVoice, geminiStatus, selectGemini,
    enabled, error, queue, current, update, test, testFollow, disable, clear, skip } = reader;
  const canSpeak = voices.length > 0 || windowsVoice || Boolean(geminiVoice);
  return (
    <section className="surface panel speech-panel" aria-labelledby="speech-title">
      <div className="panel-heading">
        <span className="section-icon cyan"><Volume2 size={20} /></span>
        <div><h2 id="speech-title">Leitor do chat</h2><p>Leitura em português com vozes locais ou do Gemini.</p></div>
        <span className="status speech-status" data-state={enabled ? "live" : "idle"}>{enabled ? "Ativo" : "Desativado"}</span>
      </div>
      <SectionMenu label="Configurações do leitor" sections={sections} selected={section} onSelect={setSection} />
      {section === "voice" && (
        <div className="speech-settings">
          <label className="speech-field">Voz
            <select value={geminiVoice ? `gemini:${geminiVoice}` : windowsVoice && (useWindows || !voices.length) ? "windows" : voices.some((voice) => voice.voiceURI === settings.voice) ? settings.voice : ""}
              onChange={(event) => {
                const value = event.target.value;
                if (value.startsWith("gemini:")) {
                  selectGemini(value.slice(7));
                } else {
                  selectGemini("");
                  selectWindows(value === "windows");
                  if (value !== "windows") update("voice", value);
                }
              }}>
              {windowsVoice && <option value="windows">Voz do Windows (português do Brasil)</option>}
              <option value="">Automática (prioriza português do Brasil)</option>
              {voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
              <optgroup label="Google Gemini">
                {geminiVoices.map((voice) => <option key={voice} value={`gemini:${voice}`}>{voice}</option>)}
              </optgroup>
            </select>
          </label>
          <label><input type="checkbox" checked={settings.autoRead} onChange={(event) => update("autoRead", event.target.checked)} /> Ativar leitura ao conectar ao TikTok</label>
          {geminiVoice && <p className="speech-note">Ao usar o Gemini, o texto aprovado pelos filtros é enviado ao Google e consome a cota da API. A voz escolhida fica salva neste navegador.</p>}
          {geminiVoice && <p className="speech-note">Se o Google falhar, o leitor tenta a voz do Windows ou a voz local em português do navegador. Sem voz alternativa, aguarda e tenta novamente, mantendo a leitura ativa.</p>}
          {!supported && !windowsVoice && <p className="speech-note">Abra o painel no Edge ou Chrome para usar a síntese de voz.</p>}
          {supported && !canSpeak && <p className="speech-note">Nenhuma voz local em português disponível. Adicione uma voz nas configurações de Fala do Windows e reabra o navegador.</p>}
          <div className="speech-sliders">
            <label className="speech-field">Velocidade · {settings.rate.toLocaleString("pt-BR")}×
              <input type="range" min={0.5} max={2} step={0.1} value={settings.rate} onChange={(event) => update("rate", event.target.valueAsNumber)} />
            </label>
            <label className="speech-field">Volume · {Math.round(settings.volume * 100)}%
              <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(event) => update("volume", event.target.valueAsNumber)} />
            </label>
          </div>
          <div className="speech-actions">
            <Button disabled={!canSpeak && !enabled} onClick={() => enabled ? disable() : test(true)}>{enabled ? "Desativar leitura" : "Ativar leitura"}</Button>
            <Button variant="outline" disabled={!canSpeak || queue.length >= queueLimit} onClick={() => test()}>Testar voz</Button>
          </div>
          <GeminiPreview volume={settings.volume} rate={settings.rate} />
        </div>
      )}
      {section === "phrase" && <div className="speech-settings">
          <label><input type="checkbox" checked={settings.readUser} onChange={(event) => update("readUser", event.target.checked)} /> Ler o nome do espectador</label>
          {settings.readUser && <>
            <label className="speech-field">O que o bot fala
              <input value={settings.announcement} maxLength={80} placeholder="{nome} disse: {mensagem}" onChange={(event) => update("announcement", event.target.value)} aria-describedby="announcement-help" />
            </label>
            <p className="speech-note" id="announcement-help">Use {"{nome}"} para o espectador e {"{mensagem}"} para o texto do chat. Se omitir {"{mensagem}"}, o texto será lido no final.</p>
            <p className="speech-note">Prévia · {announce("Fulano", "Bora jogar!", settings.announcement)}</p>
          </>}
          <div className="speech-actions"><Button variant="outline" disabled={!canSpeak || queue.length >= queueLimit} onClick={() => test()}>Testar frase</Button></div>
        </div>}
      {section === "followers" && <div className="speech-settings">
        <label><input type="checkbox" checked={settings.followEnabled} onChange={event => update("followEnabled", event.target.checked)} /> Dar boas-vindas por voz aos novos seguidores</label>
        <label className="speech-field">Frase de boas-vindas
          <textarea rows={4} maxLength={300} value={settings.followAnnouncement} onChange={event => update("followAnnouncement", event.target.value)} />
        </label>
        <p className="speech-note">Use {"{usuario}"} para o nome do novo seguidor. A frase usa a voz, velocidade e volume escolhidos e entra na fila de leitura.</p>
        <p className="speech-note">Prévia · {followText("Fulano", settings.followAnnouncement)}</p>
        <Button variant="outline" disabled={!canSpeak || queue.length >= queueLimit} onClick={testFollow}>Testar boas-vindas</Button>
        <p className="speech-note">Para ler eventos reais, mantenha a leitura ativa e a conta conectada ao TikTok. As preferências ficam salvas neste navegador.</p>
      </div>}
      {section === "filters" && <div className="speech-settings">
          <label><input type="checkbox" checked={settings.blockLinks} onChange={(event) => update("blockLinks", event.target.checked)} /> Ignorar mensagens com links</label>
          <label className="speech-field">Tamanho máximo · {settings.maxLength} caracteres
            <input type="range" min={30} max={300} step={10} value={settings.maxLength} onChange={(event) => update("maxLength", event.target.valueAsNumber)} />
          </label>
          <label className="speech-field">Termos bloqueados <input value={settings.blockedWords} maxLength={2000} placeholder="Separe por vírgulas" onChange={(event) => update("blockedWords", event.target.value)} /></label>
          <label className="speech-field">Usuários bloqueados <input value={settings.blockedUsers} maxLength={2000} placeholder="Separe por vírgulas" onChange={(event) => update("blockedUsers", event.target.value)} /></label>
        </div>}
      {error && <p className="error" role="alert">{error}</p>}
      {geminiVoice && geminiStatus && <div className="speech-actions">
        <p className="speech-note" role="status">{geminiStatus}</p>
        <Button variant="outline" onClick={() => selectGemini(geminiVoice)}>Retomar Gemini</Button>
      </div>}
      {section === "queue" && <div className="speech-queue">
        <div><h3>Fila de leitura · {queue.length}/{queueLimit}</h3><p className="speech-note">{current ? `Lendo: ${current.text}` : "Nenhuma mensagem em leitura."}</p></div>
        <div className="speech-actions">
          <Button variant="outline" disabled={!current} onClick={skip}>Pular</Button>
          <Button variant="outline" disabled={!current && !queue.length} onClick={clear}>Limpar fila</Button>
        </div>
        {!!queue.length && <ol>{queue.map((item) => <li key={item.id}>{item.text}</li>)}</ol>}
        {queue.length === queueLimit && <p className="speech-note">Fila cheia. Novas mensagens serão ignoradas enquanto não houver espaço.</p>}
      </div>}
    </section>
  );
}
