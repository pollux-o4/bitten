# ADR-0034: 참여자 실행의 소리 결과를 파일·기록 없이 웹소켓으로만 보낸다.
import io
import json
import struct
import time
import os
import wave

import folder_paths
import numpy as np
from aiohttp import web
from server import PromptServer

VERSION = "2"
STREAMED = {"BittenStreamOutput", "SaveImageWebsocket"}
FRAME = 0x42540001  # bitten 결과 프레임: u32 머리 길이 + JSON 머리 + 본문


def wav_bytes(waveform, rate):
    samples = np.clip(waveform.cpu().float().numpy().T, -1.0, 1.0)
    pcm = (samples * 32767.0).astype("<i2")
    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(pcm.shape[1])
        w.setsampwidth(2)
        w.setframerate(int(rate))
        w.writeframes(pcm.tobytes())
    return out.getvalue()


def frame(head, body):
    meta = json.dumps(head).encode()
    return struct.pack(">I", len(meta)) + meta + body


def bitten_member_run(entry):
    """bitten 참여자 실행(스트림 출력 노드가 있는 bitten 클라이언트 작업)만 지운다."""
    prompt = entry.get("prompt") or []
    if len(prompt) < 4 or not str(prompt[3].get("client_id", "")).startswith("bitten-"):
        return False
    return any(n.get("class_type") in STREAMED for n in prompt[2].values())


def written_files(entry):
    for out in entry.get("outputs", {}).values():
        for items in out.values():
            for item in items if isinstance(items, list) else []:
                if isinstance(item, dict) and "filename" in item:
                    yield item


def remove(item):
    base = folder_paths.get_directory_by_type(item.get("type", "output"))
    if not base:
        return 0
    root = os.path.abspath(base)
    path = os.path.abspath(os.path.join(root, item.get("subfolder", ""), item["filename"]))
    if os.path.commonpath([path, root]) != root or not os.path.isfile(path):
        return 0
    os.remove(path)
    return 1


@PromptServer.instance.routes.post("/bitten/purge")
async def purge(request):
    """중간 노드가 미리보기로 남긴 파일(ui 결과)을 지운다. bitten이 기록을 지우기 직전에 부른다."""
    pid = (await request.json()).get("prompt_id")
    entry = PromptServer.instance.prompt_queue.get_history(prompt_id=pid).get(pid)
    if not entry or not bitten_member_run(entry):
        return web.json_response({"removed": 0})
    return web.json_response({"removed": sum(remove(i) for i in written_files(entry))})


class BittenStreamOutput:
    DESCRIPTION = f"Sends audio to bitten over the websocket without writing files. bitten/{VERSION}"
    RETURN_TYPES = ()
    FUNCTION = "send"
    OUTPUT_NODE = True
    CATEGORY = "audio"

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"audio": ("AUDIO",)}, "hidden": {"node": "UNIQUE_ID"}}

    def send(self, audio, node=None):
        server = PromptServer.instance
        head = {"prompt_id": server.last_prompt_id, "node": node, "mime": "audio/wav"}
        for waveform in audio["waveform"]:
            server.send_sync(FRAME, frame(head, wav_bytes(waveform, audio["sample_rate"])), server.client_id)
        return {}

    @classmethod
    def IS_CHANGED(cls, **_):
        return time.time()


NODE_CLASS_MAPPINGS = {"BittenStreamOutput": BittenStreamOutput}
NODE_DISPLAY_NAME_MAPPINGS = {"BittenStreamOutput": "bitten · Stream Output"}
