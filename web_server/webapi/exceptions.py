from rest_framework.views import exception_handler


def format_erreurs(exc, context):
    """Met les erreurs de l'API au format attendu par le frontend."""
    response = exception_handler(exc, context)

    if response is None or not isinstance(response.data, dict):
        return response

    if "detail" in response.data:
        response.data = {"error": str(response.data["detail"])}
    elif "non_field_errors" in response.data:
        response.data = {"error": str(response.data["non_field_errors"][0])}

    return response
