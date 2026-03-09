# Stationery Stock Management App

A premium web application for managing college stationery stock, featuring bulk entry and detailed reporting.

## Setup & Run

The application is built with a Python (Flask) backend and a Vanilla JS frontend. It uses SQLite for data storage.

### Prerequisites

- Python 3.x
- Flask (`pip install flask`)

### Running the App

1.  Open a terminal in the project root (`d:/stock`).
2.  Run the backend server:
    ```bash
    python backend/app.py
    ```
3.  Open your browser and navigate to:
    [http://localhost:5000](http://localhost:5000)

## Features

- **Dashboard**: Overview of total stock, daily activity, and quick actions.
- **Items Management**: Add and view stationery items.
- **Stock In (Bulk)**: Add multiple items at once via a dynamic table.
- **Stock Out**: Issue stock to departments with purpose tracking.
- **Reports**: Filtered views of issued and received stock with **Excel** and **PDF** export options.

## Technologies

- **Frontend**: HTML5, CSS3 (Modern Variables), JavaScript (ES6+).
- **Backend**: Python Flask.
- **Database**: SQLite.
- **Libraries**: FontAwesome, XLSX (SheetJS), jsPDF.
