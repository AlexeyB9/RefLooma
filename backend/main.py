from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import FileResponse
from pydantic import AnyHttpUrl, BaseModel, ConfigDict, StringConstraints

from . import documents
from .config import ROOT, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL
from .retrieval import answer_question


@asynccontextmanager
async def lifespan(_app):
    documents.initialize()
    yield


app = FastAPI(title="RefLooma API", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")


class DocumentInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: Annotated[str, StringConstraints(min_length=2, max_length=160)]
    product: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    version: Annotated[str, StringConstraints(min_length=1, max_length=50)]
    url: AnyHttpUrl
    tags: Annotated[str, StringConstraints(max_length=280)] = ""
    body: Annotated[str, StringConstraints(min_length=30, max_length=18000)]


class QuestionInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    question: Annotated[str, StringConstraints(min_length=4, max_length=1500)]
    product: Annotated[str, StringConstraints(max_length=60)] = ""
    version: Annotated[str, StringConstraints(max_length=50)] = ""
    mode: Literal["answer", "diagnostic"] = "answer"


@app.get("/api/config")
def config():
    if SUPABASE_URL.startswith("https://") and SUPABASE_PUBLISHABLE_KEY.startswith("sb_publishable_"):
        return {"cloud": {"url": SUPABASE_URL, "publishableKey": SUPABASE_PUBLISHABLE_KEY}}
    return {"cloud": None}


@app.get("/api/documents")
def document_list():
    return documents.list_documents()


@app.get("/api/documents/{identifier}")
def document_detail(identifier: str):
    document = documents.read_document(identifier)
    if document is None:
        raise HTTPException(404, "Документ не найден.")
    return document


@app.post("/api/documents", status_code=201)
def create_document(data: DocumentInput):
    return documents.save_document(data.model_dump(mode="json"))


@app.put("/api/documents/{identifier}")
def change_document(identifier: str, data: DocumentInput):
    document = documents.save_document(data.model_dump(mode="json"), identifier)
    if document is None:
        raise HTTPException(404, "Документ уже удалён.")
    return document


@app.delete("/api/documents/{identifier}", status_code=204)
def remove_document(identifier: str):
    if not documents.delete_document(identifier):
        raise HTTPException(404, "Документ уже удалён.")
    return Response(status_code=204)


@app.post("/api/ask")
def ask(data: QuestionInput):
    return answer_question(**data.model_dump())


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str):
    root = ROOT / "dist"
    index = root / "index.html"
    requested = (root / path).resolve()
    if path.startswith("api/") or not requested.is_relative_to(root):
        raise HTTPException(404)
    if requested.is_file() and requested != index:
        return FileResponse(requested)
    if not index.is_file():
        raise HTTPException(503, "Соберите интерфейс командой npm run build.")
    return FileResponse(index, headers={"Cache-Control": "no-cache"})
