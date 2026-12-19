# Retail Demand Forecasting System

## 🚀 Live Demo

**Live Application:** [Retail Demand Forecasting System](https://retail-demand-forecasting-system-n1p0.onrender.com)

> Replace the placeholder above with your deployed Render URL after deployment.

## 📌 About the Project

The **Retail Demand Forecasting System** is a machine learning application that predicts the expected sales quantity of a product (SKU) at a particular retail store for a selected future month.

A user selects a Store ID, Product/SKU ID, Category, Month, and Year. The application sends these details to a FastAPI backend, which uses the saved machine learning pipeline to predict expected sales in units.

**Note:** This project predicts product demand (expected sales). It does not directly calculate the stock quantity a store should purchase or keep. Inventory planning would also require information such as current stock, incoming orders, supplier lead time, and safety stock.

## ✨ Features

- Predict expected product sales for a selected store and future month.
- Simple web interface served directly by FastAPI.
- Frontend HTML, CSS, and JavaScript are embedded in `main.py`; separate static frontend files are not required.
- Pydantic validates prediction inputs.
- Store, SKU, and Category dropdown options are read from the fitted model's encoder.
- The saved preprocessing and prediction pipeline is loaded once when the backend starts.
- Health-check endpoint to check whether the model is loaded.
- Interactive API documentation provided by FastAPI.

## 🧠 Machine Learning Workflow

The notebook uses one dataset and splits the months chronologically into training and testing periods (80% training and 20% testing). The testing period is used to compare the forecasting approaches and select the best trainable model.

The notebook compares these approaches:

1. Random Forest Regressor
2. XGBoost Regressor
3. Naive Forecasting
4. ARIMA
5. LSTM

The dataset's existing `BaselineForecast` column is also evaluated as a benchmark.

The models are evaluated using:

- MAE (Mean Absolute Error)
- RMSE (Root Mean Squared Error)
- R² Score
- SMAPE (Symmetric Mean Absolute Percentage Error)
- WAPE (Weighted Absolute Percentage Error)

The exported model supplied with this project is a **Random Forest regression pipeline**. It includes the preprocessing steps and the trained model in one saved object. The notebook selects the best trainable model using the lowest WAPE.

> **Evaluation note:** Because the testing period is used to compare models and select the winner, its score is a model-selection score rather than an independent final estimate of generalization performance. A separate validation period can be introduced in a future version.

## 🏗️ Project Structure

```bash
Retail-Demand-Forecasting/
│
├── main.py
├── demand_forecasting_model.pkl
├── requirements.txt
├── README.md
├── .python-version
├── .gitignore
│
├── datasets/
│ └── demand_forecasting.csv
│
├── notebooks/
│ └── demand_forecasting_organized.ipynb
│
├── static/
│ ├── index.html
│ ├── style.css
│ └── script.js
│
└── venv/ # Local virtual environment (do not upload)
```

Keep `main.py` and `demand_forecasting_model.pkl` in the same directory. The notebook and dataset are used for model development; the running web application needs the backend file and exported model.

## 🛠️ Technologies Used

- **Python 3.13**
- **Pandas** and **NumPy** – data handling
- **Matplotlib** – data visualization
- **Scikit-learn** – preprocessing pipeline, Random Forest, and evaluation metrics
- **XGBoost** – gradient boosting model comparison
- **Statsmodels** – ARIMA forecasting
- **TensorFlow / Keras** – LSTM forecasting
- **FastAPI** – backend and web application server
- **Pydantic** – request validation
- **Joblib** – loading the exported model
- **HTML, CSS, and JavaScript** – frontend embedded in `main.py`

## ⚙️ Run Locally

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd Retail-Demand-Forecasting
```

### 2. Create a virtual environment

On Windows:

```bash
py -3.13 -m venv venv
venv\Scripts\activate
```

### 3. Install the backend dependencies

The exported model was created with **scikit-learn 1.10.0**. Use the same version when loading it.

```bash
python -m pip install --upgrade pip
python -m pip install fastapi "uvicorn[standard]" pydantic joblib pandas scikit-learn==1.10.0
```

### 4. Check the model file

Make sure this file exists beside `main.py`:

```text
demand_forecasting_model.pkl
```

### 5. Start the server

```bash
python -m uvicorn main:app --reload
```

### 6. Open the application

- **Web application:** http://127.0.0.1:8000
- **API documentation:** http://127.0.0.1:8000/docs
- **Health check:** http://127.0.0.1:8000/health

## 🔌 API Endpoints

| Method | Endpoint   | Description                                                             |
| ------ | ---------- | ----------------------------------------------------------------------- |
| `GET`  | `/`        | Displays the web application.                                           |
| `GET`  | `/health`  | Checks whether the server and model are ready.                          |
| `GET`  | `/options` | Returns available Store IDs, SKU IDs, and Categories for the dropdowns. |
| `POST` | `/predict` | Returns the predicted sales quantity for the supplied inputs.           |
| `GET`  | `/docs`    | Opens FastAPI's interactive API documentation.                          |

### Prediction Input

The `/predict` endpoint expects these fields:

| Field      | Type    | Description                      |
| ---------- | ------- | -------------------------------- |
| `store_id` | String  | Store identifier.                |
| `sku_id`   | String  | Product/SKU identifier.          |
| `category` | String  | Product category.                |
| `month`    | Integer | Forecast month from 1 to 12.     |
| `year`     | Integer | Forecast year from 2000 to 2100. |

### Example Request

```json
{
  "store_id": "STORE_ID_FROM_OPTIONS",
  "sku_id": "SKU_ID_FROM_OPTIONS",
  "category": "CATEGORY_FROM_OPTIONS",
  "month": 1,
  "year": 2027
}
```

Use real values returned by `/options`; the example values above are placeholders.

### Example Response

```json
{
  "store_id": "STORE_ID_FROM_OPTIONS",
  "sku_id": "SKU_ID_FROM_OPTIONS",
  "category": "CATEGORY_FROM_OPTIONS",
  "month": 1,
  "year": 2027,
  "predicted_sales": 1250.0,
  "unit": "units"
}
```

The predicted value above is illustrative only. Actual predictions depend on the selected inputs and the trained model.

## 🚀 Deployment on Render

To deploy the application as a Render Web Service:

- **Environment:** Python
- **Build Command:**

```bash
pip install fastapi "uvicorn[standard]" pydantic joblib pandas scikit-learn==1.10.0
```

- **Start Command:**

```bash
uvicorn main:app --host 0.0.0.0 --port $PORT
```

Make sure `main.py` and `demand_forecasting_model.pkl` are included in the deployed project, and that the model filename matches the filename expected by the backend.

## ⚠️ Important Notes

- Use **scikit-learn 1.10.0** to load the supplied model. Scikit-learn does not guarantee that models saved with one version will work correctly with another version.
- Only load `.pkl` or Joblib model files from trusted sources because deserializing an untrusted file can execute code.
- The model predicts expected sales, not recommended inventory or reorder quantity.
- Predictions for Store IDs, SKU IDs, or Categories that were not present in the model's training data are rejected by the API.

## 👨‍💻 Author

**Your Name**

- GitHub: `ADD_YOUR_GITHUB_PROFILE_LINK`
