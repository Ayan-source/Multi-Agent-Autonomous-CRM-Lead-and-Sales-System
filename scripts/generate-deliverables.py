"""Generate the project report, PDF and editable presentation."""
import runpy
from pathlib import Path
runpy.run_path(str(Path(__file__).with_name('build-documents.py')),run_name='__main__')
