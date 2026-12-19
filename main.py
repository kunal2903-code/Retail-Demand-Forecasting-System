from contextlib import asynccontextmanager
from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field


# Base Directory (works locally and on Render)
BASE_DIR = Path(__file__).resolve().parent

# Model Path (Random Forest Pipeline)
model_path = BASE_DIR / "demand_forecasting_model.pkl"

# Static Folder Path
static_dir = BASE_DIR / "static"

# Input columns the pipeline expects (exact order)
model_features = ["Store_ID", "SKU_ID", "Category", "month", "year"]


#=======================================================================
# Request & Response Schemas

# Input Schema
class PredictionInput(BaseModel):
    store_id: str = Field(..., min_length=1, description="Store ID",
                          json_schema_extra={"example": "S01"})
    sku_id: str = Field(..., min_length=1, description="Product / SKU ID",
                        json_schema_extra={"example": "SKU_0083"})
    category: str = Field(..., min_length=1, description="Product category",
                          json_schema_extra={"example": "A"})
    month: int = Field(..., ge=1, le=12, description="Month number (1-12)",
                       json_schema_extra={"example": 6})
    year: int = Field(..., ge=2000, le=2100, description="Forecast year",
                      json_schema_extra={"example": 2027})


# Predicted Output Schema
class PredictionResponse(BaseModel):
    store_id: str
    sku_id: str
    category: str
    month: int
    year: int
    predicted_sales: float
    unit: str = "units"


# Options Schema (for the frontend dropdowns)
class OptionsResponse(BaseModel):
    store_ids: list[str]
    sku_ids: list[str]
    categories: list[str]


# Health Response Schema
class HealthResponse(BaseModel):
    status: str
    model_loaded: bool


#=======================================================================

# Model Loading & Lifespan Management

# Load the model once the server starts
ml_model = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Loading the model...")
    model = joblib.load(model_path)
    ml_model["RF"] = model

    # Read the valid Store IDs, SKU IDs and Categories from the fitted encoder
    encoder = (
        model.named_steps["preprocessor"]
        .named_transformers_["categorical"]
        .named_steps["encoder"]
    )
    ml_model["options"] = {
        "store_ids": [str(v) for v in encoder.categories_[0]],
        "sku_ids": [str(v) for v in encoder.categories_[1]],
        "categories": [str(v) for v in encoder.categories_[2]],
    }

    print("Model loaded successfully...")

    yield  # Server is waiting for requests.

    ml_model.clear()  # After server closes, the model is removed from memory


#=======================================================================

# Create the FastAPI app

app = FastAPI(
    title="Demand Forecasting API",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_headers=["*"],
    allow_methods=["*"]
)

# Mount the static files (style.css, script.js)
app.mount("/static", StaticFiles(directory=static_dir), name="static")


#=======================================================================

# API Endpoints

# 1. Serve UI at homepage ('/')
@app.get("/", include_in_schema=False)
def serve_ui():
    return FileResponse(static_dir / "index.html")


# 2. Health Check Endpoint ('/health')
@app.get("/health", response_model=HealthResponse)
def health_check():
    return HealthResponse(
        status="Server is running...",
        model_loaded="RF" in ml_model
    )


# 3. Dropdown Options Endpoint ('/options')
@app.get("/options", response_model=OptionsResponse)
def get_options():
    options = ml_model.get("options")

    if options is None:
        raise HTTPException(status_code=503, detail="Model is not loaded yet. Please try again!")

    return OptionsResponse(**options)


# 4. Predict Demand Endpoint ('/predict')
@app.post("/predict", response_model=PredictionResponse)
def predict_demand(input_data: PredictionInput):

    rf_model = ml_model.get("RF")
    options = ml_model.get("options")

    if rf_model is None or options is None:
        raise HTTPException(status_code=503, detail="Model is not loaded yet. Please try again!")

    # 1. Check the values exist in the model's training data
    if input_data.store_id not in options["store_ids"]:
        raise HTTPException(status_code=422, detail="Unknown Store ID. Please select a listed store.")

    if input_data.sku_id not in options["sku_ids"]:
        raise HTTPException(status_code=422, detail="Unknown SKU ID. Please select a listed product.")

    if input_data.category not in options["categories"]:
        raise HTTPException(status_code=422, detail="Unknown Category. Please select a listed category.")

    # 2. Build a one-row DataFrame with the exact training column names
    input_df = pd.DataFrame([{
        "Store_ID": input_data.store_id,
        "SKU_ID": input_data.sku_id,
        "Category": input_data.category,
        "month": input_data.month,
        "year": input_data.year,
    }], columns=model_features)

    # 3. Run prediction (the pipeline handles imputing + encoding itself)
    try:
        prediction = float(rf_model.predict(input_df)[0])
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Prediction error: {error}")

    # 4. Return prediction response
    return PredictionResponse(
        store_id=input_data.store_id,
        sku_id=input_data.sku_id,
        category=input_data.category,
        month=input_data.month,
        year=input_data.year,
        predicted_sales=prediction
    )